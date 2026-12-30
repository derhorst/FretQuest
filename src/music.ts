/** Basic pitch arithmetic. MIDI note numbers are the common currency of the library. */

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER_TO_PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface NoteNameOptions {
  /** Use flats (Bb) instead of sharps (A#). */
  flats?: boolean;
  /** Append the octave number (scientific pitch notation, A4 = 440 Hz). Default true. */
  octave?: boolean;
}

export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

/** Fractional MIDI note number of a frequency. */
export function frequencyToMidi(frequency: number, a4 = 440): number {
  return 69 + 12 * Math.log2(frequency / a4);
}

export function pitchClass(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12;
}

export function pitchClassName(pc: number, flats = false): string {
  return (flats ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];
}

export function noteName(midi: number, options: NoteNameOptions = {}): string {
  const rounded = Math.round(midi);
  const name = pitchClassName(pitchClass(rounded), options.flats);
  return options.octave === false ? name : `${name}${Math.floor(rounded / 12) - 1}`;
}

/** Parses scientific pitch notation ("E2", "F#3", "Bb2") into a MIDI note number. Numbers pass through. */
export function parseNote(note: string | number): number {
  if (typeof note === 'number') {
    if (!Number.isFinite(note)) throw new RangeError(`Invalid MIDI note: ${note}`);
    return note;
  }
  const match = /^\s*([A-Ga-g])([#b♯♭]*)\s*(-?\d+)\s*$/.exec(note);
  if (!match) throw new SyntaxError(`Cannot parse note "${note}" (expected e.g. "E2", "F#3", "Bb2")`);
  let pc = LETTER_TO_PITCH_CLASS[match[1].toUpperCase()];
  for (const accidental of match[2]) pc += accidental === '#' || accidental === '♯' ? 1 : -1;
  return (Number(match[3]) + 1) * 12 + pc;
}

/** Deviation of `frequency` from the equal-tempered pitch of `midi`, in cents. */
export function centsOff(frequency: number, midi: number, a4 = 440): number {
  return 1200 * Math.log2(frequency / midiToFrequency(midi, a4));
}

export function centsToRatio(cents: number): number {
  return 2 ** (cents / 1200);
}
