import type { Fretboard } from '../src/engine/index.ts';
import { mix, pluck } from './synth.ts';

export interface Strum {
  /** Chord shape, lowest string first; "x" leaves a string alone, so it rings on. */
  shape: string;
  /** Seconds. */
  at: number;
  /** Relative loudness of this strum. Default 1. */
  level?: number;
}

/**
 * A guitar as it behaves physically: every string carries one note at a time. Striking a string
 * ends whatever it was sounding, and a string that the next chord does not use keeps ringing.
 */
export function playStrings(board: Fretboard, strums: ReadonlyArray<Strum>, options: { sampleRate?: number; tail?: number; spread?: number } = {}): Float32Array {
  const sampleRate = options.sampleRate ?? 48000;
  const spread = options.spread ?? 0.008;
  const end = Math.max(...strums.map((strum) => strum.at)) + (options.tail ?? 0.8);
  const perString: Array<Array<{ midi: number; at: number; level: number }>> = Array.from({ length: board.strings }, () => []);
  strums.forEach((strum) => {
    board.positionsFromShape(strum.shape).forEach((position, order) => {
      perString[position.string].push({ midi: board.midiAt(position.string, position.fret), at: strum.at + order * spread, level: strum.level ?? 1 });
    });
  });

  const parts: Array<{ samples: Float32Array; at: number }> = [];
  perString.forEach((notes, string) => {
    notes.forEach((note, index) => {
      const until = notes[index + 1]?.at ?? end;
      const samples = pluck(note.midi, { sampleRate, duration: until - note.at, amplitude: 0.12 * note.level, seed: string * 1000 + index * 17 + note.midi });
      // The finger or pick touching the string stops it within a few milliseconds.
      const fade = Math.min(samples.length, Math.round(0.006 * sampleRate));
      if (notes[index + 1]) for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
      parts.push({ samples, at: note.at });
    });
  });
  return mix(parts, { sampleRate, duration: end });
}
