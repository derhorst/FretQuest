import { pitchClass } from './music.ts';

/** Chord qualities as semitone intervals above the root. Earlier entries win ties. */
export const CHORD_QUALITIES: Readonly<Record<string, ReadonlyArray<number>>> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  add9: [0, 2, 4, 7],
  '7sus4': [0, 5, 7, 10],
  '9': [0, 2, 4, 7, 10],
  m9: [0, 2, 3, 7, 10],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  mMaj7: [0, 3, 7, 11],
};

const QUALITY_ALIASES: Record<string, string> = {
  maj: '',
  M: '',
  min: 'm',
  '-': 'm',
  M7: 'maj7',
  min7: 'm7',
  '-7': 'm7',
  sus: 'sus4',
  '°': 'dim',
  '+': 'aug',
  '°7': 'dim7',
  ø: 'm7b5',
  mmaj7: 'mMaj7',
};

const ROOT_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const ROOT_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const ROOT_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "common" spells roots the way chord charts usually do (C#, Eb, F#, Ab, Bb). */
export type ChordSpelling = 'common' | 'sharps' | 'flats';

export interface Chord {
  /** Pitch class of the root (0 = C). */
  root: number;
  /** Key of `CHORD_QUALITIES`, e.g. "", "m", "7". */
  quality: string;
  /** Root and quality, e.g. "Am7". */
  name: string;
  /** Pitch class of the lowest note, if known. */
  bass: number | null;
  /** `name` with the bass added when it is not the root, e.g. "C/E". */
  symbol: string;
  /** Pitch classes of the chord tones, root first. */
  pitchClasses: number[];
  /** 0..1, how well the sounding pitch classes fit the chord. */
  confidence: number;
}

export interface ChordDetectOptions {
  /** MIDI note or pitch class of the lowest note; resolves ambiguities such as Am7 vs. C6. */
  bass?: number | null;
  /** Qualities to consider. Default: all of `CHORD_QUALITIES`. */
  qualities?: ReadonlyArray<string>;
  /** Default 0.72. */
  minConfidence?: number;
  spelling?: ChordSpelling;
}

function rootName(pc: number, spelling: ChordSpelling = 'common'): string {
  const names = spelling === 'sharps' ? ROOT_NAMES_SHARP : spelling === 'flats' ? ROOT_NAMES_FLAT : ROOT_NAMES;
  return names[((pc % 12) + 12) % 12];
}

export function buildChord(root: number, quality: string, bass: number | null = null, confidence = 1, spelling: ChordSpelling = 'common'): Chord {
  const intervals = CHORD_QUALITIES[quality];
  if (!intervals) throw new RangeError(`Unknown chord quality "${quality}"`);
  const rootPc = ((root % 12) + 12) % 12;
  const bassPc = bass === null ? null : pitchClass(bass);
  const name = rootName(rootPc, spelling) + quality;
  return {
    root: rootPc,
    quality,
    name,
    bass: bassPc,
    symbol: bassPc !== null && bassPc !== rootPc ? `${name}/${rootName(bassPc, spelling)}` : name,
    pitchClasses: intervals.map((interval) => (rootPc + interval) % 12),
    confidence,
  };
}

/** Parses a chord symbol such as "Am7", "F#m", "Bbmaj7" or "C/E". */
export function parseChord(symbol: string, spelling: ChordSpelling = 'common'): Chord {
  const match = /^\s*([A-G])([#b♯♭]?)([^/\s]*)(?:\/([A-G])([#b♯♭]?))?\s*$/.exec(symbol);
  if (!match) throw new SyntaxError(`Cannot parse chord "${symbol}"`);
  const accidental = (sign: string) => (sign === '#' || sign === '♯' ? 1 : sign ? -1 : 0);
  const quality = match[3] in CHORD_QUALITIES ? match[3] : QUALITY_ALIASES[match[3]];
  if (quality === undefined) throw new SyntaxError(`Unknown chord quality "${match[3]}" in "${symbol}"`);
  const root = LETTERS[match[1]] + accidental(match[2]);
  const bass = match[4] ? LETTERS[match[4]] + accidental(match[5]) : null;
  return buildChord(root, quality, bass, 1, spelling);
}

export function transposeChord(chord: Chord, semitones: number, spelling: ChordSpelling = 'common'): Chord {
  return buildChord(chord.root + semitones, chord.quality, chord.bass === null ? null : chord.bass + semitones, chord.confidence, spelling);
}

/**
 * Finds the chord that best explains a 12-bin pitch class profile (index 0 = C). Returns null
 * when fewer than two pitch classes are active or nothing fits well enough.
 */
export function detectChord(chroma: ArrayLike<number>, options: ChordDetectOptions = {}): Chord | null {
  let max = 0;
  for (let i = 0; i < 12; i++) if (chroma[i] > max) max = chroma[i];
  if (max <= 0) return null;

  // Saturate the profile: whether a chord tone is there matters, how loud its string is does not.
  const profile = new Float64Array(12);
  let active = 0;
  let energy = 0;
  for (let i = 0; i < 12; i++) {
    if (chroma[i] < 0.2 * max) continue;
    profile[i] = Math.min(1, chroma[i] / (0.45 * max));
    energy += profile[i] * profile[i];
    active++;
  }
  if (active < 2) return null;
  const norm = Math.sqrt(energy);

  const bass = options.bass === null || options.bass === undefined ? null : pitchClass(options.bass);
  const qualities = options.qualities ?? Object.keys(CHORD_QUALITIES);
  let best: { root: number; quality: string; score: number; fit: number } | null = null;
  qualities.forEach((quality, priority) => {
    const intervals = CHORD_QUALITIES[quality];
    if (!intervals) throw new RangeError(`Unknown chord quality "${quality}"`);
    for (let root = 0; root < 12; root++) {
      let dot = 0;
      for (const interval of intervals) dot += profile[(root + interval) % 12];
      const fit = dot / (norm * Math.sqrt(intervals.length));
      // Every tone beyond a triad has to earn its place: a faint extra pitch class is far more
      // often a harmonic or a string ringing on than a seventh or ninth.
      const score = fit + (bass === root ? 0.05 : 0) - priority * 0.001 - Math.max(0, intervals.length - 3) * 0.04;
      if (!best || score > best.score) best = { root, quality, score, fit };
    }
  });
  const found = best as { root: number; quality: string; score: number; fit: number } | null;
  if (!found || found.fit < (options.minConfidence ?? 0.72)) return null;
  // A bass note outside the chord is more likely a misreading than an exotic slash chord.
  const intervals = CHORD_QUALITIES[found.quality];
  const chordBass = bass !== null && intervals.includes((bass - found.root + 12) % 12) ? bass : null;
  return buildChord(found.root, found.quality, chordBass, Math.min(1, found.fit), options.spelling);
}

/** Names the chord formed by a set of MIDI notes, e.g. the notes of a fingering. */
export function identifyChord(notes: ReadonlyArray<number>, options: Omit<ChordDetectOptions, 'bass'> = {}): Chord | null {
  if (notes.length === 0) return null;
  const chroma = new Float64Array(12);
  for (const note of notes) chroma[pitchClass(note)] = 1;
  return detectChord(chroma, { ...options, bass: Math.min(...notes) });
}
