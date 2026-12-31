import { centsToRatio, midiToFrequency } from './music.ts';
import { estimateNotes, lowerBound, type NoteEstimate } from './multipitch.ts';
import type { Peak } from './spectrum.ts';

export interface MatchOptions {
  /** Verify picks and repeated strums against the prior sound in matchAttack. */
  verifyAttack?: boolean;
  a4?: number;
  /** How far a partial may be from its ideal position, in cents. Default 45. */
  tolerance?: number;
  /** Partials more than this many dB below the strongest peak do not count. Default 40. */
  floorDb?: number;
  /** Fraction of the expected notes that must be present for a hit. Default 1. */
  minCoverage?: number;
  /** In voicings of four or more notes, allow one missing octave doubling. */
  allowMissingDoubling?: boolean;
  /** Also fail when clearly audible notes sound that were not expected. Default false. */
  strict?: boolean;
  /** An unexpected note counts once it reaches this fraction of the strongest expected note. Default 0.5. */
  extraThreshold?: number;
  /** Notes considered when looking for unexpected ones. Default: MIDI 28..96. */
  candidates?: ReadonlyArray<number>;
}

export interface NoteMatch {
  midi: number;
  present: boolean;
  /** 0..1, weighted share of the first six harmonics that were found. */
  score: number;
  /** Deviation of the fundamental from equal temperament, if it was found. */
  cents: number | null;
}

export interface MatchResult {
  hit: boolean;
  /** With verifyAttack, false when the sound may just be a release or a ringing string. */
  freshAttack?: boolean;
  /** Fraction of the expected notes that are present. */
  coverage: number;
  notes: NoteMatch[];
  /** Clearly audible notes that were not expected. */
  extra: NoteEstimate[];
}

/**
 * Only below this frequency may a note be confirmed without its fundamental. Higher up every
 * microphone delivers the fundamental, and the fifth harmonics of a root and its fifth would
 * otherwise pass for the major third above them.
 */
const MISSING_FUNDAMENTAL_LIMIT = 180;

const DEFAULT_CANDIDATES = Array.from({ length: 69 }, (_, index) => 28 + index);

/**
 * Checks whether the expected notes are sounding. This is the question a practice game asks and
 * it is far more robust than transcribing blindly: each note only has to be confirmed, and
 * octave doublings inside a chord are verified like any other note.
 *
 * A note is present when its fundamental is found; for low notes the second and third harmonic
 * will do, because small microphones barely pick up the low strings' fundamentals. A harmonic of
 * a lower note can stand in for a higher one, so a note played an octave too low still passes
 * unless `strict` is set.
 */
export function matchNotes(peaks: ReadonlyArray<Peak>, expected: ReadonlyArray<number>, options: MatchOptions = {}): MatchResult {
  const a4 = options.a4 ?? 440;
  const ratio = centsToRatio(options.tolerance ?? 45);
  const notes: NoteMatch[] = expected.map((midi) => ({ midi, present: false, score: 0, cents: null }));
  if (peaks.length === 0 || expected.length === 0) return { hit: false, coverage: 0, notes, extra: [] };

  let maxAmplitude = 0;
  for (const peak of peaks) if (peak.amplitude > maxAmplitude) maxAmplitude = peak.amplitude;
  const floor = maxAmplitude * 10 ** (-(options.floorDb ?? 40) / 20);
  const top = peaks[peaks.length - 1].frequency * ratio;
  const explained = new Uint8Array(peaks.length);
  let reference = 0;
  let present = 0;

  for (const note of notes) {
    const f0 = midiToFrequency(note.midi, a4);
    const found: boolean[] = [];
    let total = 0;
    let got = 0;
    let salience = 0;
    for (let h = 1; f0 * h <= top; h++) {
      const low = (f0 * h) / ratio;
      const high = f0 * h * ratio;
      let best = -1;
      for (let i = lowerBound(peaks, low); i < peaks.length && peaks[i].frequency <= high; i++) {
        explained[i] = 1;
        if (best < 0 || peaks[i].amplitude > peaks[best].amplitude) best = i;
      }
      if (h > 6) continue;
      const weight = 1 / Math.sqrt(h);
      total += weight;
      found[h] = best >= 0 && peaks[best].amplitude >= floor;
      if (found[h]) {
        got += weight;
        salience += weight * Math.sqrt(peaks[best].amplitude / maxAmplitude);
        if (h === 1) note.cents = 1200 * Math.log2(peaks[best].frequency / f0);
      }
    }
    note.score = total > 0 ? got / total : 0;
    note.present = Boolean(found[1] || (f0 < MISSING_FUNDAMENTAL_LIMIT && found[2] && found[3]));
    if (note.present) present++;
    if (salience > reference) reference = salience;
  }

  const expectedSet = new Set(expected);
  const residual = peaks.filter((_, index) => !explained[index]);
  const extra = estimateNotes(
    residual,
    (options.candidates ?? DEFAULT_CANDIDATES).filter((midi) => !expectedSet.has(midi)),
    { a4, referenceAmplitude: maxAmplitude, minSalience: Math.max(0.3, (options.extraThreshold ?? 0.5) * reference), relativeThreshold: 0.5 },
  );

  const coverage = present / notes.length;
  // Relax a voicing without losing a distinguishing tone such as the third.
  const missing = options.allowMissingDoubling && notes.length >= 4 && present === notes.length - 1
    ? notes.find(note => !note.present) : undefined;
  const doubled = missing && notes.some(note => note.present && note.midi % 12 === missing.midi % 12);
  const hit = (coverage >= (options.minCoverage ?? 1) - 1e-9 || !!doubled) && (!options.strict || extra.length === 0);
  return { hit, coverage, notes, extra };
}
