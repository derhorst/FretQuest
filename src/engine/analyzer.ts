import { detectChord, parseChord, transposeChord, type Chord, type ChordSpelling } from './chords.ts';
import { Decimator } from './decimator.ts';
import { nextPowerOfTwo } from './fft.ts';
import { Fretboard, type FretboardOptions, type FretPosition, type TuningInput } from './fretboard.ts';
import { matchNotes, type MatchOptions, type MatchResult } from './match.ts';
import { estimateNotes, type NoteEstimate } from './multipitch.ts';
import { frequencyToMidi, midiToFrequency, noteName, parseNote, pitchClass } from './music.ts';
import { OnsetDetector, type OnsetOptions } from './onset.ts';
import { PitchDetector } from './pitch.ts';
import { attackPeaks, hasPluck, ringingGain, stringRestart, strongestNear } from './attack.ts';
import { Spectrum, type Peak } from './spectrum.ts';

export interface AnalyzerOptions extends FretboardOptions {
  sampleRate: number;
  /** Alternative to `tuning` / `capo` / `frets`. */
  fretboard?: Fretboard;
  /** Reference pitch in Hz. Default 440. */
  a4?: number;
  /** Analysis window in samples (power of two). Default: chosen from sample rate and lowest string, 4096 for a guitar at 44.1/48 kHz. */
  windowSize?: number;
  /** Samples between two frames. Default windowSize / 8 (about 11 ms). */
  hopSize?: number;
  /** Input below this level (dBFS) is treated as silence. Default -55. */
  minLevelDb?: number;
  /** Minimum periodicity for `frame.pitch`. Default 0.8. */
  minClarity?: number;
  /** Maximum number of simultaneous notes. Default: number of strings. */
  maxPolyphony?: number;
  /** Chord qualities to recognise (keys of `CHORD_QUALITIES`). Default: all. */
  chordQualities?: ReadonlyArray<string>;
  /** Spell note names with flats. Default false. */
  flats?: boolean;
  chordSpelling?: ChordSpelling;
  onset?: OnsetOptions;
}

export interface DetectedPitch {
  /** Nearest MIDI note. */
  midi: number;
  name: string;
  frequency: number;
  /** Deviation from that note in cents (-50..50). */
  cents: number;
  /** 0..1 periodicity. */
  clarity: number;
  /** Where the note can be played in the current tuning, frets relative to the capo. */
  positions: FretPosition[];
}

export interface DetectedNote extends NoteEstimate {
  name: string;
  positions: FretPosition[];
  /**
   * The note was already sounding before the last attack and has not been struck again: a
   * string left ringing from the previous chord. Such notes do not count towards the chord
   * once a new chord has been strummed.
   */
  ringing: boolean;
}

export interface DetectedChord extends Chord {
  /**
   * The chord as the player thinks of it with a capo on: the symbol transposed down by the capo
   * fret ("G" for a sounding A with the capo on fret 2). Null without a capo or with a partial one.
   */
  shape: string | null;
}

export interface TrackedNote {
  midi: number;
  name: string;
  frequency: number;
  /** Time at which the note was first heard. */
  startTime: number;
  positions: FretPosition[];
}

export interface Frame {
  /** Time of the newest sample in this frame, in seconds (see `GuitarAnalyzer.push`). */
  time: number;
  /** RMS level of the analysis window in dBFS. */
  levelDb: number;
  silent: boolean;
  /** A note or chord was struck in this frame. */
  onset: boolean;
  onsetStrength: number;
  /** How broadly the treble spectrum rose during this hop, from 0 to 1. */
  pickSpread?: number;
  /** Single-note pitch estimate; meaningful while one note sounds. */
  pitch: DetectedPitch | null;
  /** Notes sounding together, lowest first. Octave doublings are folded into the lower note. */
  notes: DetectedNote[];
  /** More than one note is clearly sounding. */
  polyphonic: boolean;
  /** Smoothed pitch class profile (index 0 = C). */
  chroma: Float32Array;
  /** Best chord for this frame, unsmoothed. */
  chord: DetectedChord | null;
  /** The single note that is being held, after debouncing. */
  activeNote: TrackedNote | null;
  /** Set in the frame in which a note starts (also when the same note is struck again). */
  noteStarted: TrackedNote | null;
  noteEnded: TrackedNote | null;
  /** The chord that is being held, after debouncing. */
  activeChord: DetectedChord | null;
  /** `activeChord` differs from the previous frame. */
  chordChanged: boolean;
}

/** Partials below this frequency are taken from the long low-register window. */
const SPLIT_FREQUENCY = 600;
/** The long window counts as lagging behind once the short one finds this much more level. */
const LAG_LIMIT = 1.25;
/** Seconds after an attack during which the pitch class profile is left alone. */
const ATTACK_HOLD = 0.07;
/** Seconds after the profile has restarted from which chord tones are released slowly. */
const SETTLE_TIME = 0.13;
/** The count of struck notes starts this many seconds before the profile restarts. */
const STRUM_LEAD = 0.04;
/** Attacks closer together than this belong to the same strum. */
const STRUM_SPAN = 0.15;
/** The analysis window starts this many seconds before the frame that reported the attack. */
const ATTACK_LEAD = 0.012;
/** Seconds after an attack over a ringing chord until levels before and after can be compared. */
const COMPARE_HOLD = 0.12;
/** A strum is a new chord, rather than one more note over a ringing one, from this many struck notes. */
const STRUM_NOTES = 3;
/** Level range of the spectral peaks that are kept, in dB below the strongest one. */
const PEAK_RANGE_DB = 50;

/**
 * The detection engine. It has no dependency on the browser: feed it mono samples from any
 * source (microphone, file, worker) and it returns one `Frame` per hop.
 */
export class GuitarAnalyzer {
  readonly sampleRate: number;
  readonly a4: number;
  private readonly options: AnalyzerOptions;
  private board!: Fretboard;
  private window = 0;
  private hop = 0;
  private buffer!: Float32Array;
  private pending = 0;
  private clock = 0;
  private spectrum!: Spectrum;
  private decimator!: Decimator;
  private lowBuffer!: Float32Array;
  private lowSpectrum!: Spectrum;
  private pitchDetector!: PitchDetector;
  private onsetDetector!: OnsetDetector;
  private candidates: number[] = [];
  private minFrequency = 0;
  private maxFrequency = 0;
  private peaks: Peak[] = [];
  private notes: DetectedNote[] = [];
  private readonly chroma = new Float32Array(12);
  private readonly current = new Float32Array(12);
  private readonly bassHistory: number[] = [];
  private bassFrames = 16;
  private attack = -Infinity;
  private beforeAttack: Peak[] = [];
  private spreadStroke = false;
  private beforePluck: Peak[] = [];
  private pluckOverChord = false;
  private pluckAge = Infinity;
  private lowestNew = Infinity;
  private hold = ATTACK_HOLD;
  private profiled = true;
  private rawChord: DetectedChord | null = null;
  private strummed = false;
  private strumFrames = 0;
  private chromaRate = 0;
  private chromaRelease = 0;
  private positionCache = new Map<number, FretPosition[]>();

  private activeNote: TrackedNote | null = null;
  private pendingNote: { midi: number; frequency: number; time: number; frames: number } | null = null;
  private noteGap = 0;
  private retrigger = false;
  private activeChord: DetectedChord | null = null;
  private pendingChord: { chord: DetectedChord | null; frames: number } | null = null;
  private noteStableFrames = 2;
  private noteReleaseFrames = 4;
  private chordStableFrames = 4;
  private chordReleaseFrames = 10;

  constructor(options: AnalyzerOptions) {
    if (!(options.sampleRate > 0)) throw new RangeError('sampleRate is required');
    this.options = options;
    this.sampleRate = options.sampleRate;
    this.a4 = options.a4 ?? 440;
    this.configure(options.fretboard ?? new Fretboard(options));
  }

  get fretboard(): Fretboard {
    return this.board;
  }

  get windowSize(): number {
    return this.window;
  }

  get hopSize(): number {
    return this.hop;
  }

  /** Spectral peaks of the most recent frame. */
  get spectralPeaks(): ReadonlyArray<Peak> {
    return this.peaks;
  }

  setFretboard(fretboard: Fretboard | FretboardOptions): void {
    this.configure(fretboard instanceof Fretboard ? fretboard : new Fretboard(fretboard));
  }

  setTuning(tuning: TuningInput): void {
    this.configure(this.board.withTuning(tuning));
  }

  setCapo(capo: number | ReadonlyArray<number>): void {
    this.configure(this.board.withCapo(capo));
  }

  /** Clears all history and restarts the sample clock, e.g. after a pause in the audio stream. */
  reset(): void {
    this.buffer.fill(0);
    this.lowBuffer.fill(0);
    this.decimator.reset();
    this.pending = 0;
    this.clock = 0;
    this.peaks = [];
    this.notes = [];
    this.chroma.fill(0);
    this.bassHistory.length = 0;
    this.attack = -Infinity;
    this.beforeAttack = [];
    this.spreadStroke = false;
    this.beforePluck = [];
    this.pluckOverChord = false;
    this.pluckAge = Infinity;
    this.lowestNew = Infinity;
    this.hold = ATTACK_HOLD;
    this.profiled = true;
    this.rawChord = null;
    this.strummed = false;
    this.strumFrames = 0;
    this.onsetDetector.reset();
    this.activeNote = null;
    this.pendingNote = null;
    this.activeChord = null;
    this.pendingChord = null;
    this.noteGap = 0;
    this.retrigger = false;
  }

  /**
   * Feeds mono samples (-1..1) and returns the frames completed by them. `endTime` is the time
   * of the last sample on whatever clock the caller uses (the AudioContext clock in
   * `GuitarListener`); without it time simply counts the samples pushed so far.
   */
  push(samples: Float32Array, endTime?: number): Frame[] {
    const { buffer, hop, window } = this;
    const startTime = endTime === undefined ? this.clock : endTime - samples.length / this.sampleRate;
    const frames: Frame[] = [];
    let offset = 0;
    while (offset < samples.length) {
      const count = Math.min(hop - this.pending, samples.length - offset);
      buffer.copyWithin(0, count);
      buffer.set(samples.subarray(offset, offset + count), window - count);
      this.decimator.process(samples, offset, count, this.lowBuffer);
      offset += count;
      this.pending += count;
      if (this.pending === hop) {
        this.pending = 0;
        frames.push(this.analyze(startTime + offset / this.sampleRate));
      }
    }
    this.clock = startTime + samples.length / this.sampleRate;
    return frames;
  }

  /**
   * Checks whether the given notes (MIDI numbers or names such as "E2") sound in the most recent
   * frame. Use `fretboard.notesFromShape("x32010")` to get the notes of a fingering.
   */
  match(expected: ReadonlyArray<number | string>, options: MatchOptions = {}): MatchResult {
    return matchNotes(this.peaks, expected.map(parseNote), { a4: this.a4, candidates: this.candidates, ...options });
  }

  /** Match notes attributable to the last pick attack, excluding sustained strings. */
  matchAttack(expected: ReadonlyArray<number | string>, options: MatchOptions = {}): MatchResult {
    const notes = expected.map(parseNote);
    const baseline = notes.length === 1 ? this.beforePluck : this.beforeAttack;
    const a4 = options.a4 ?? this.a4;
    const frequency = notes.length === 1 ? midiToFrequency(notes[0], a4) : undefined;
    const overChord = options.verifyAttack && this.pluckOverChord && baseline.length > 0;
    const gain = overChord && !this.spreadStroke ? ringingGain(this.peaks, baseline, frequency) : 1;
    const root = overChord && frequency
      ? stringRestart(this.peaks, baseline, frequency, this.lowBuffer, this.decimator.outputRate, this.pluckAge, gain)
      : undefined;
    const fresh = attackPeaks(this.peaks, baseline, notes, a4, this.pluckAge, gain, root);
    const result = matchNotes(fresh, notes, { a4, candidates: this.candidates, ...options });
    if (!options.verifyAttack) return result;
    const minimumDb = this.options.minLevelDb ?? -55;
    const plucked = (frequency: number) => hasPluck(this.peaks, fresh, baseline, frequency, minimumDb);
    if (notes.length === 1) {
      const other = result.hit ? undefined : result.extra[0];
      if (other) result.freshAttack = plucked(other.frequency);
      else if (root !== undefined) result.freshAttack = !!root && root.amplitude >= 10 ** (minimumDb / 20);
      else result.freshAttack = plucked(midiToFrequency(notes[0] + (result.notes[0].cents ?? 0) / 100, a4));
    } else if (notes.length >= 3 && !result.hit) {
      // Re-striking a ringing chord more softly replaces its fundamentals
      // without raising them. Require multiple pick contacts and recheck the
      // whole voicing, including the configured intonation and extra notes.
      if (baseline.length && this.spreadStroke && !result.extra.length) {
        const full = this.match(notes, options);
        if (full.hit) return full;
      }
      // Lifting a finger can pluck one open string quite clearly. The rest
      // of the previous chord is still audible, but isn't a new attempt.
      // Require two independent new tones or multiple pick contacts. For a
      // repeated strum the new energy may be in the upper partials alone.
      // Faint strings released together can also make several contacts.
      let prior = 0;
      for (const peak of baseline) prior = Math.max(prior, peak.amplitude);
      const threshold = Math.max(10 ** (minimumDb / 20), prior * 0.35);
      result.freshAttack = this.notes.length >= 2 && (this.spreadStroke
        ? fresh.some(peak => peak.amplitude >= threshold)
        : this.notes.filter(n => strongestNear(fresh, n.frequency) >= threshold && plucked(n.frequency)).length >= 2);
    } else if (notes.length === 2 && !result.hit && baseline.length) {
      result.freshAttack = this.spreadStroke || (this.strummed && gain <= 1.1) ||
        result.extra.some(note => plucked(note.frequency));
    }
    return result;
  }

  /**
   * Checks whether a chord sounds, in any voicing: every pitch class of the chord has to be among
   * the notes detected over the last frames. `extra` lists detected notes outside the chord,
   * which fail the match when `strict` is set.
   */
  matchChord(chord: string | Chord, options: Pick<MatchOptions, 'minCoverage' | 'strict'> = {}): MatchResult {
    const target = typeof chord === 'string' ? parseChord(chord) : chord;
    let max = 0;
    for (const value of this.chroma) if (value > max) max = value;
    const sounding = (pc: number) => max > 0 && this.chroma[pc] >= 0.2 * max;
    const notes = target.pitchClasses.map((pc) => {
      const detected = this.notes.filter((note) => pitchClass(note.midi) === pc).sort((a, b) => b.salience - a.salience)[0];
      const midi = detected?.midi ?? this.candidates.find((candidate) => pitchClass(candidate) === pc) ?? pc;
      return { midi, present: sounding(pc), score: max > 0 ? Math.min(1, this.chroma[pc] / (0.3 * max)) : 0, cents: detected?.cents ?? null };
    });
    const coverage = notes.filter((note) => note.present).length / notes.length;
    const extra = this.notes.filter((note) => !target.pitchClasses.includes(pitchClass(note.midi)) && sounding(pitchClass(note.midi)));
    const hit = coverage >= (options.minCoverage ?? 1) - 1e-9 && (!options.strict || extra.length === 0);
    return { hit, coverage, notes, extra };
  }

  private configure(fretboard: Fretboard): void {
    const { sampleRate, options, a4 } = this;
    this.board = fretboard;
    this.candidates = fretboard.playableNotes();
    this.positionCache = new Map();
    const lowest = midiToFrequency(fretboard.lowestNote, a4);
    this.minFrequency = midiToFrequency(fretboard.lowestNote - 2, a4);
    this.maxFrequency = midiToFrequency(fretboard.highestNote + 2, a4);

    const window = options.windowSize ?? Math.max(nextPowerOfTwo(0.04 * sampleRate), nextPowerOfTwo((5 * sampleRate) / lowest));
    const hop = options.hopSize ?? window / 8;
    if (window !== this.window || hop !== this.hop) {
      if ((window & (window - 1)) !== 0) throw new RangeError('windowSize must be a power of two');
      if (!Number.isInteger(hop) || hop < 1 || hop > window) throw new RangeError('hopSize must be between 1 and windowSize');
      this.window = window;
      this.hop = hop;
      this.buffer = new Float32Array(window);
      this.spectrum = new Spectrum(window, sampleRate);
      // Low chord tones sit closer together than the main window can resolve, so the register
      // below SPLIT_FREQUENCY gets a window twice as long, on a decimated copy of the signal.
      this.decimator = new Decimator(sampleRate, Math.max(1, Math.floor(sampleRate / 2800)), SPLIT_FREQUENCY + 50);
      const lowSize = 2 ** Math.round(Math.log2((2 * window) / this.decimator.factor));
      this.lowBuffer = new Float32Array(lowSize);
      this.lowSpectrum = new Spectrum(lowSize, this.decimator.outputRate);
      this.onsetDetector = new OnsetDetector(sampleRate, { minLevelDb: (options.minLevelDb ?? -55) + 5, ...options.onset });
      const hopSeconds = hop / sampleRate;
      this.chromaRate = 1 - Math.exp(-hopSeconds / 0.04);
      this.chromaRelease = 1 - Math.exp(-hopSeconds / 0.15);
      this.bassFrames = Math.max(4, Math.round(0.2 / hopSeconds));
      this.noteStableFrames = Math.max(2, Math.round(0.03 / hopSeconds));
      this.noteReleaseFrames = Math.max(2, Math.round(0.06 / hopSeconds));
      this.chordStableFrames = Math.max(2, Math.round(0.05 / hopSeconds));
      this.chordReleaseFrames = Math.max(3, Math.round(0.12 / hopSeconds));
    }
    const pitchSize = Math.min(window, Math.max(nextPowerOfTwo((3 * sampleRate) / this.minFrequency), nextPowerOfTwo(0.02 * sampleRate)));
    this.pitchDetector = new PitchDetector(pitchSize, sampleRate, { minFrequency: this.minFrequency, maxFrequency: this.maxFrequency });
    this.reset();
  }

  private positionsFor(midi: number): FretPosition[] {
    let positions = this.positionCache.get(midi);
    if (!positions) {
      positions = this.board.positionsFor(midi);
      this.positionCache.set(midi, positions);
    }
    return positions;
  }

  private analyze(time: number): Frame {
    const { buffer, window, options, a4 } = this;
    let energy = 0;
    for (let i = 0; i < window; i++) energy += buffer[i] * buffer[i];
    const levelDb = 10 * Math.log10(energy / window + 1e-12);
    const silent = levelDb < (options.minLevelDb ?? -55);
    const onset = this.onsetDetector.process(buffer, window, time);

    // An attack opens a new chapter: what the spectrum showed just before it is kept, so that
    // strings merely ringing on can be told from those that were struck. Several attacks in
    // quick succession are one strum.
    // A fast melody can have multiple independent picks within one strum.
    this.pluckAge += this.hop / this.sampleRate;
    if (onset.onset) {
      this.beforePluck = this.peaks;
      this.pluckOverChord = this.notes.length > 1;
      this.pluckAge = 0;
    }
    if (onset.onset && time - this.attack > STRUM_SPAN) {
      this.attack = time;
      this.beforeAttack = this.peaks;
      this.spreadStroke = false;
      this.strummed = false;
      this.strumFrames = 0;
      this.lowestNew = Infinity;
      this.profiled = false;
      // After silence the new chord can be read as soon as the pick noise is over. Over a
      // ringing chord it takes longer until the window is long enough to compare levels.
      this.hold = this.beforeAttack.length > 0 ? COMPARE_HOLD : ATTACK_HOLD;
    }
    const sinceAttack = time - this.attack;
    // Let the first pick leave the short analysis window. A finger lift
    // may start the group just before the actual downstroke, so also check
    // for further string contacts after the most recent onset in the group.
    const pickAge = sinceAttack < 0.1 ? sinceAttack : this.pluckAge;
    if (pickAge >= 0.02 && pickAge < 0.1 && onset.picking) this.spreadStroke = true;

    let pitch: DetectedPitch | null = null;
    this.peaks = [];
    this.notes = [];
    if (!silent) {
      const estimate = this.pitchDetector.detect(buffer, window - this.pitchDetector.size);
      if (estimate && estimate.clarity >= (options.minClarity ?? 0.8) && estimate.frequency >= this.minFrequency && estimate.frequency <= this.maxFrequency) {
        const exact = frequencyToMidi(estimate.frequency, a4);
        const midi = Math.round(exact);
        pitch = {
          midi,
          name: noteName(midi, { flats: options.flats }),
          frequency: estimate.frequency,
          cents: (exact - midi) * 100,
          clarity: estimate.clarity,
          positions: this.positionsFor(midi),
        };
      }

      // Until the windows have filled with sound from after the attack they are cut down to
      // it. Otherwise the previous chord would stay in the spectrum for as long as the window
      // is, and be read into the new one.
      const span = sinceAttack + ATTACK_LEAD;
      const shortSeconds = window / this.sampleRate;
      const longSeconds = this.lowBuffer.length / this.decimator.outputRate;
      const lowest = Math.max(30, this.minFrequency * 0.95);
      this.spectrum.compute(buffer, 0, span < shortSeconds ? Math.max(0.03, span) * this.sampleRate : window);
      let low: Peak[];
      if (span < shortSeconds) {
        low = this.spectrum.findPeaks(lowest, SPLIT_FREQUENCY, PEAK_RANGE_DB);
      } else if (span < longSeconds) {
        this.lowSpectrum.compute(this.lowBuffer, 0, span * this.decimator.outputRate);
        low = this.lowSpectrum.findPeaks(lowest, SPLIT_FREQUENCY, PEAK_RANGE_DB);
      } else {
        // Both windows see the band below the split. If the long one reads clearly lower, the
        // sound has changed without an attack being noticed, and the short window is used on
        // its own. Otherwise the long window, with its finer resolution, supplies the low
        // partials, scaled to the short window's level.
        this.lowSpectrum.compute(this.lowBuffer);
        const longEnergy = this.lowSpectrum.bandEnergy(lowest, SPLIT_FREQUENCY);
        const shortEnergy = this.spectrum.bandEnergy(lowest, SPLIT_FREQUENCY);
        const gain = longEnergy > 0 ? Math.sqrt(shortEnergy / longEnergy) : Infinity;
        if (gain > LAG_LIMIT) {
          low = this.spectrum.findPeaks(lowest, SPLIT_FREQUENCY, PEAK_RANGE_DB);
        } else {
          low = this.lowSpectrum.findPeaks(lowest, SPLIT_FREQUENCY, PEAK_RANGE_DB);
          for (const peak of low) peak.amplitude *= Math.max(0.25, gain);
        }
      }
      const high = this.spectrum.findPeaks(SPLIT_FREQUENCY * 0.99, Math.min(5500, this.sampleRate * 0.45), PEAK_RANGE_DB);
      let max = 0;
      for (const peak of low) if (peak.amplitude > max) max = peak.amplitude;
      for (const peak of high) if (peak.amplitude > max) max = peak.amplitude;
      const floor = max * 10 ** (-PEAK_RANGE_DB / 20);
      this.peaks = [...low, ...high.filter((peak) => peak.frequency >= SPLIT_FREQUENCY || low.length === 0)]
        .filter((peak) => peak.amplitude >= floor)
        .sort((a, b) => a.frequency - b.frequency);
      this.notes = estimateNotes(this.peaks, this.candidates, { a4, maxNotes: options.maxPolyphony ?? this.board.strings }).map((note) => ({
        ...note,
        name: noteName(note.midi, { flats: options.flats }),
        positions: this.positionsFor(note.midi),
        ringing: false,
      }));
    }

    const notes = this.notes;
    let strongest = 0;
    let second = 0;
    for (const note of notes) {
      if (note.salience > strongest) {
        second = strongest;
        strongest = note.salience;
      } else if (note.salience > second) second = note.salience;
    }
    const polyphonic = notes.length > 1 && second >= 0.4 * strongest;

    // Strings left ringing from the previous chord. A strum that brings at least three notes
    // is a new chord; whatever lies below its lowest new note, was there before and has not
    // become louder was simply not struck. Only that case is judged: higher up, level alone
    // cannot tell a string that rings on from one that was struck again, because other strings
    // contributed to the same partials before. A single note over ringing strings is an
    // arpeggio, and there everything counts.
    let undecided = false;
    let struck = Infinity;
    if (this.beforeAttack.length > 0 && sinceAttack >= this.hold - STRUM_LEAD) {
      struck = 0;
      let lowestNew = Infinity;
      const levels = notes.map((note) => this.levelsAround(note.midi));
      notes.forEach((note, index) => {
        const { now, before } = levels[index];
        const isNew = before < 0.3 * now;
        if (isNew || now > 1.1 * before) struck++;
        if (isNew && note.midi < lowestNew) lowestNew = note.midi;
      });
      if (!this.strummed) {
        this.strumFrames = struck >= STRUM_NOTES ? this.strumFrames + 1 : 0;
        if (this.strumFrames >= 3) this.strummed = true;
      }
      // As long as it is open whether this is a strum, strings that may only be ringing on keep
      // the profile waiting a little longer.
      undecided = !this.strummed && sinceAttack < this.hold + STRUM_LEAD && levels.some(({ now, before }) => before >= 0.3 * now && now <= before);
      if (this.strummed) {
        this.lowestNew = Math.min(this.lowestNew, lowestNew);
        notes.forEach((note, index) => {
          const { now, before } = levels[index];
          note.ringing = note.midi < this.lowestNew && before >= 0.3 * now && now <= before;
        });
      }
    }
    const counts = (note: DetectedNote) => !note.ringing;

    // The pitch class profile is built from the detected notes and smoothed over roughly 40 ms.
    // Right after an attack the analysis still sees mostly pick noise, so the profile is left
    // alone for a moment.
    const reading = silent || (sinceAttack >= this.hold && !undecided);
    if (reading) {
      // The first look after an attack that struck several notes starts from nothing, so that
      // the old chord and the new one are never read as one. A single note joins what is there.
      if (!this.profiled) {
        this.profiled = true;
        if (struck >= 2 || this.strummed) {
          this.chroma.fill(0);
          this.bassHistory.length = 0;
        }
      }
      const current = this.current.fill(0);
      // Each pitch class counts with its strongest note, so doubled strings do not drown the third.
      for (const note of notes) {
        if (!counts(note)) continue;
        // The third harmonic of a string sits a fifth above it (an octave higher). When that
        // string's own fundamental is not resolved, the harmonic can pass for a quiet note
        // there, so a quiet note a fifth above a loud one counts for half ...
        const shadowed =
          notes.some((other) => counts(other) && (note.midi - other.midi === 7 || note.midi - other.midi === 19) && note.salience < 0.6 * other.salience) &&
          // ... provided that string's fifth harmonic is there as well, a major sixth higher.
          strongestNear(this.peaks, (midiToFrequency(note.midi, a4) * 5) / 3) > 0;
        const value = shadowed ? note.salience / 2 : note.salience;
        const pc = pitchClass(note.midi);
        if (value > current[pc]) current[pc] = value;
      }
      // Quick to take up a tone and, once the chord has settled, slow to let it go: a chord tone
      // squeezed between two louder partials drops out of single frames and must not flip the
      // chord each time.
      const settled = !silent && sinceAttack >= this.hold + SETTLE_TIME;
      for (let pc = 0; pc < 12; pc++) {
        const change = current[pc] - this.chroma[pc];
        this.chroma[pc] += (change < 0 && settled ? this.chromaRelease : this.chromaRate) * change;
      }
    }
    let chord: DetectedChord | null = null;
    if (!reading) {
      // Until the new sound can be read, the chord that was there stays.
      chord = this.rawChord;
    } else if (!silent && notes.length > 1) {
      // The bass is the lowest note that shows up regularly: low strings beat against each
      // other and vanish from single frames.
      const lowest = notes.find((note) => counts(note) && note.salience >= 0.3 * strongest);
      if (lowest) this.bassHistory.push(lowest.midi);
      if (this.bassHistory.length > this.bassFrames) this.bassHistory.shift();
      // A bass is only named once it has been seen for a moment; the lowest string is the last to be resolved.
      const bass = this.bassHistory.length >= this.chordStableFrames ? lowestRegular(this.bassHistory) : null;
      const found = detectChord(this.chroma, { bass, qualities: options.chordQualities, spelling: options.chordSpelling });
      if (found) chord = this.withShape(found);
    }

    this.rawChord = chord;
    const frame: Frame = {
      time,
      levelDb,
      silent,
      onset: onset.onset,
      onsetStrength: onset.strength,
      pickSpread: onset.pickSpread,
      pitch,
      notes,
      polyphonic,
      chroma: this.chroma.slice(),
      chord,
      activeNote: null,
      noteStarted: null,
      noteEnded: null,
      activeChord: null,
      chordChanged: false,
    };
    this.trackNote(frame);
    this.trackChord(frame);
    return frame;
  }

  /**
   * Level of a note now and just before the attack. Only the fundamental is compared: higher
   * partials coincide with other strings (the second partial of E3 is the fundamental of E4),
   * so a newly struck string would make every string below it look louder. The second partial
   * stands in where a low string shows no fundamental at all.
   */
  private levelsAround(midi: number): { now: number; before: number } {
    const f0 = midiToFrequency(midi, this.a4);
    for (let h = 1; h <= 2; h++) {
      const now = strongestNear(this.peaks, f0 * h);
      const before = strongestNear(this.beforeAttack, f0 * h);
      if (now > 0 || before > 0) return { now, before };
    }
    return { now: 0, before: 0 };
  }

  private withShape(chord: Chord): DetectedChord {
    const capo = this.board.uniformCapo;
    return { ...chord, shape: capo ? transposeChord(chord, -capo, this.options.chordSpelling).symbol : null };
  }

  /** Debounces the single-note pitch into note start / end events. */
  private trackNote(frame: Frame): void {
    const candidate = frame.pitch && !frame.polyphonic ? frame.pitch : null;
    if (frame.onset && this.activeNote) this.retrigger = true;

    if (candidate && this.activeNote && candidate.midi === this.activeNote.midi && !this.retrigger) {
      this.noteGap = 0;
      this.pendingNote = null;
    } else if (candidate) {
      if (this.pendingNote && this.pendingNote.midi === candidate.midi) this.pendingNote.frames++;
      else this.pendingNote = { midi: candidate.midi, frequency: candidate.frequency, time: frame.time, frames: 1 };
      if (this.pendingNote.frames >= this.noteStableFrames) {
        frame.noteEnded = this.activeNote;
        this.activeNote = {
          midi: candidate.midi,
          name: candidate.name,
          frequency: candidate.frequency,
          startTime: this.pendingNote.time,
          positions: candidate.positions,
        };
        frame.noteStarted = this.activeNote;
        this.pendingNote = null;
        this.noteGap = 0;
        this.retrigger = false;
      }
    } else {
      this.pendingNote = null;
    }
    if (this.activeNote && !frame.noteStarted && (!candidate || candidate.midi !== this.activeNote.midi)) {
      if (++this.noteGap > this.noteReleaseFrames || frame.silent) {
        frame.noteEnded = this.activeNote;
        this.activeNote = null;
        this.noteGap = 0;
        this.retrigger = false;
      }
    }
    frame.activeNote = this.activeNote;
  }

  /** A chord has to persist for about 50 ms before it replaces the active one. */
  private trackChord(frame: Frame): void {
    const symbol = frame.chord?.symbol ?? null;
    const activeSymbol = this.activeChord?.symbol ?? null;
    if (symbol === activeSymbol) {
      this.pendingChord = null;
      if (frame.chord) this.activeChord = frame.chord;
    } else {
      if (this.pendingChord && (this.pendingChord.chord?.symbol ?? null) === symbol) this.pendingChord.frames++;
      else this.pendingChord = { chord: frame.chord, frames: 1 };
      const needed = symbol === null ? this.chordReleaseFrames : this.chordStableFrames;
      if (this.pendingChord.frames >= needed || (symbol === null && frame.silent)) {
        this.activeChord = frame.chord;
        this.pendingChord = null;
        frame.chordChanged = true;
      }
    }
    frame.activeChord = this.activeChord;
  }
}

/** The lowest value that makes up at least 30% of the list. */
function lowestRegular(values: ReadonlyArray<number>): number | null {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let lowest: number | null = null;
  for (const [value, count] of counts) if (count >= 0.3 * values.length && (lowest === null || value < lowest)) lowest = value;
  return lowest;
}
