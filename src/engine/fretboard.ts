import { parseNote } from './music.ts';

/** Open-string notes from the lowest-pitched string to the highest. */
export const TUNINGS = {
  standard: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  dropD: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  doubleDropD: ['D2', 'A2', 'D3', 'G3', 'B3', 'D4'],
  dropC: ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'],
  halfStepDown: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'],
  fullStepDown: ['D2', 'G2', 'C3', 'F3', 'A3', 'D4'],
  dadgad: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'],
  openD: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'],
  openE: ['E2', 'B2', 'E3', 'G#3', 'B3', 'E4'],
  openG: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'],
  openA: ['E2', 'A2', 'E3', 'A3', 'C#4', 'E4'],
  openC: ['C2', 'G2', 'C3', 'G3', 'C4', 'E4'],
  sevenString: ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  baritone: ['B1', 'E2', 'A2', 'D3', 'F#3', 'B3'],
  bass: ['E1', 'A1', 'D2', 'G2'],
  bass5: ['B0', 'E1', 'A1', 'D2', 'G2'],
  ukulele: ['G4', 'C4', 'E4', 'A4'],
} as const;

export type TuningName = keyof typeof TUNINGS;
/** A preset name or the open strings from lowest to highest, as note names or MIDI numbers. */
export type TuningInput = TuningName | ReadonlyArray<string | number>;

export interface FretboardOptions {
  /** Default "standard". */
  tuning?: TuningInput;
  /** Capo fret (0 = none). An array gives one value per string for partial capos. */
  capo?: number | ReadonlyArray<number>;
  /** Number of frets on the neck, counted from the nut. Default 22. */
  frets?: number;
}

/**
 * A position as written in tablature: `string` is the index into the tuning (0 = lowest-pitched
 * string) and `fret` counts from the capo, so fret 0 is the open string with the capo on.
 */
export interface FretPosition {
  string: number;
  fret: number;
}

/** One entry per string, lowest first; `null` or "x" mutes the string. */
export type FretShape = string | ReadonlyArray<number | null | 'x' | 'X'>;

/** Maps between tablature positions and sounding pitches for one tuning and capo setting. */
export class Fretboard {
  /** MIDI notes of the open strings without capo, lowest string first. */
  readonly tuning: ReadonlyArray<number>;
  /** Capo fret per string. */
  readonly capo: ReadonlyArray<number>;
  readonly frets: number;
  readonly tuningName: TuningName | null;

  constructor(options: FretboardOptions = {}) {
    const tuning = options.tuning ?? 'standard';
    if (typeof tuning === 'string') {
      if (!(tuning in TUNINGS)) throw new RangeError(`Unknown tuning "${tuning}"`);
      this.tuningName = tuning;
      this.tuning = TUNINGS[tuning].map(parseNote);
    } else {
      if (tuning.length === 0) throw new RangeError('A tuning needs at least one string');
      this.tuningName = null;
      this.tuning = tuning.map(parseNote);
    }
    this.frets = options.frets ?? 22;
    const capo = options.capo ?? 0;
    const perString = typeof capo === 'number' ? this.tuning.map(() => capo) : [...capo];
    if (perString.length !== this.tuning.length) {
      throw new RangeError(`Capo array needs ${this.tuning.length} entries, got ${perString.length}`);
    }
    for (const fret of perString) {
      if (!Number.isInteger(fret) || fret < 0 || fret > this.frets) throw new RangeError(`Invalid capo fret ${fret}`);
    }
    this.capo = perString;
  }

  get strings(): number {
    return this.tuning.length;
  }

  /** The capo fret if it is the same on every string, otherwise null (partial capo). */
  get uniformCapo(): number | null {
    return this.capo.every((fret) => fret === this.capo[0]) ? this.capo[0] : null;
  }

  /** Sounding MIDI note of a tablature position. */
  midiAt(string: number, fret: number): number {
    this.checkString(string);
    if (fret < 0 || fret > this.frets - this.capo[string]) {
      throw new RangeError(`Fret ${fret} is out of range on string ${string}`);
    }
    return this.tuning[string] + this.capo[string] + fret;
  }

  /** Sounding notes of the open strings with the capo applied. */
  openNotes(): number[] {
    return this.tuning.map((midi, string) => midi + this.capo[string]);
  }

  /** Every position that sounds the given MIDI note, lowest string first. */
  positionsFor(midi: number): FretPosition[] {
    const positions: FretPosition[] = [];
    for (let string = 0; string < this.tuning.length; string++) {
      const fret = midi - this.tuning[string] - this.capo[string];
      if (fret >= 0 && fret <= this.frets - this.capo[string]) positions.push({ string, fret });
    }
    return positions;
  }

  get lowestNote(): number {
    return Math.min(...this.openNotes());
  }

  get highestNote(): number {
    return Math.max(...this.tuning.map((midi) => midi + this.frets));
  }

  /** All MIDI notes that can be played, ascending. */
  playableNotes(): number[] {
    const notes = new Set<number>();
    for (let string = 0; string < this.tuning.length; string++) {
      for (let fret = this.capo[string]; fret <= this.frets; fret++) notes.add(this.tuning[string] + fret);
    }
    return [...notes].sort((a, b) => a - b);
  }

  /** Sounding notes of a list of positions. */
  notesAt(positions: ReadonlyArray<FretPosition>): number[] {
    return positions.map(({ string, fret }) => this.midiAt(string, fret));
  }

  /**
   * Sounding notes of a chord shape such as "x32010" (lowest string first, frets relative to the
   * capo). Use an array or a dash-separated string ("x-10-12-12-11-x") for frets above 9.
   */
  notesFromShape(shape: FretShape): number[] {
    return this.notesAt(this.positionsFromShape(shape));
  }

  positionsFromShape(shape: FretShape): FretPosition[] {
    const entries: ReadonlyArray<string | number | null> =
      typeof shape === 'string' ? (/[-\s,]/.test(shape.trim()) ? shape.trim().split(/[-\s,]+/) : [...shape.trim()]) : shape;
    if (entries.length !== this.tuning.length) {
      throw new RangeError(`Shape needs ${this.tuning.length} entries, got ${entries.length}`);
    }
    const positions: FretPosition[] = [];
    entries.forEach((entry, string) => {
      if (entry === null || entry === 'x' || entry === 'X') return;
      const fret = Number(entry);
      if (!Number.isInteger(fret)) throw new SyntaxError(`Invalid fret "${entry}" in shape`);
      this.midiAt(string, fret);
      positions.push({ string, fret });
    });
    return positions;
  }

  withCapo(capo: number | ReadonlyArray<number>): Fretboard {
    return new Fretboard({ tuning: this.tuningName ?? this.tuning, capo, frets: this.frets });
  }

  withTuning(tuning: TuningInput): Fretboard {
    const strings = typeof tuning === 'string' ? TUNINGS[tuning]?.length : tuning.length;
    const capo = this.uniformCapo ?? (strings === this.strings ? this.capo : 0);
    return new Fretboard({ tuning, capo, frets: this.frets });
  }

  private checkString(string: number): void {
    if (!Number.isInteger(string) || string < 0 || string >= this.tuning.length) {
      throw new RangeError(`String index ${string} is out of range (0..${this.tuning.length - 1})`);
    }
  }
}
