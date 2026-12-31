import { centsToRatio, midiToFrequency } from './music.ts';
import type { Peak } from './spectrum.ts';

export interface NoteEstimate {
  midi: number;
  /** Measured fundamental in Hz (the equal-tempered value if the fundamental itself was not found). */
  frequency: number;
  /** Deviation from equal temperament in cents. */
  cents: number;
  /** Harmonic sum of the note; roughly 1 for a pure tone at the level of the strongest partial. */
  salience: number;
}

export interface MultiPitchOptions {
  a4?: number;
  /** How far a partial may be from its ideal position, in cents. Default 40. */
  tolerance?: number;
  /** Default 6. */
  maxNotes?: number;
  /** Number of harmonics that contribute to the salience. Default 10. */
  harmonics?: number;
  /** Notes weaker than this fraction of the strongest note are dropped. Default 0.3. */
  relativeThreshold?: number;
  /** Absolute salience a note needs. Default 0.8. */
  minSalience?: number;
  /** Amplitude that counts as full scale. Defaults to the strongest peak. */
  referenceAmplitude?: number;
}

/** Share of the two neighbouring partials that a partial is expected to reach (0.5 = their mean). */
const SMOOTHNESS = 0.5;

/** Semitones from a note to its 2nd..5th harmonic. */
const HARMONIC_INTERVALS = [12, 19, 24, 28];
/** A note on a harmonic of another note needs this share of that note's salience. */
const HARMONIC_SHARE = 0.65;

interface Scored {
  midi: number;
  score: number;
  fundamental: number;
  /** How many of the first four harmonics were found. */
  matched: number;
}

/**
 * Estimates the notes sounding together from the spectral peaks, limited to `candidates` (usually
 * every note playable in the current tuning). The note with the largest harmonic sum is taken,
 * its partials are removed and the search repeats on what is left.
 *
 * Because the partials of a note an octave (or an octave plus a fifth) above an already found
 * note coincide with partials of that note, such doublings are folded into the lower note.
 */
export function estimateNotes(peaks: ReadonlyArray<Peak>, candidates: ReadonlyArray<number>, options: MultiPitchOptions = {}): NoteEstimate[] {
  if (peaks.length === 0 || candidates.length === 0) return [];
  const a4 = options.a4 ?? 440;
  const ratio = centsToRatio(options.tolerance ?? 40);
  const maxNotes = options.maxNotes ?? 6;
  const harmonics = options.harmonics ?? 10;
  const relativeThreshold = options.relativeThreshold ?? 0.3;
  const minSalience = options.minSalience ?? 0.8;

  let reference = options.referenceAmplitude ?? 0;
  if (!reference) for (const peak of peaks) if (peak.amplitude > reference) reference = peak.amplitude;
  if (reference <= 0) return [];
  // What is left of every peak (linear, full scale = 1) after the notes found so far.
  const residual = peaks.map((peak) => Math.min(1, peak.amplitude / reference));
  const top = peaks[peaks.length - 1].frequency * ratio;

  const score = (midi: number): Scored => {
    const f0 = midiToFrequency(midi, a4);
    let sum = 0;
    let first = 0;
    let fundamental = 0;
    let matched = 0;
    let overtones = 0;
    for (let h = 1; h <= harmonics; h++) {
      const target = f0 * h;
      if (target > top) break;
      const index = strongestWithin(peaks, residual, target / ratio, target * ratio);
      if (index < 0) continue;
      // Square-root compression keeps weak strings of a chord visible next to loud ones.
      const weight = Math.sqrt(residual[index]);
      sum += weight / Math.sqrt(h);
      if (h <= 4) matched++;
      if (h === 2 || h === 3) overtones++;
      if (h === 1) {
        first = weight;
        fundamental = peaks[index].frequency;
      }
    }
    // A candidate without its own fundamental is most likely a sub-harmonic of what is sounding.
    // It is only considered at all with both its second and third harmonic, which is what a low
    // string looks like through a small microphone.
    if (first < 0.15 && overtones < 2) sum = 0;
    return { midi, score: sum * (0.5 + 0.5 * Math.min(1, first / 0.15)), fundamental, matched };
  };

  const notes: NoteEstimate[] = [];
  const taken = new Set<number>();
  const partials: number[] = [];
  let strongest = 0;
  for (let round = 0; notes.length < maxNotes && round < maxNotes * 3; round++) {
    let best: Scored | null = null;
    for (const midi of candidates) {
      if (taken.has(midi)) continue;
      const scored = score(midi);
      if (!best || scored.score > best.score) best = scored;
    }
    if (!best || best.score < minSalience) break;
    if (best.matched < 2) {
      // A lone partial is noise or a leftover, never a plucked string.
      taken.add(best.midi);
      continue;
    }
    if (notes.length === 0) strongest = best.score;
    else if (best.score < relativeThreshold * strongest) break;
    taken.add(best.midi);
    if (notes.length > 0) {
      // Leftovers of an imperfect subtraction show up as a single partial, or on a harmonic of a
      // note that is already there. Both need better evidence than a note of their own would.
      let required = 0;
      for (const note of notes) if (HARMONIC_INTERVALS.includes(best.midi - note.midi)) required = Math.max(required, HARMONIC_SHARE * note.salience);
      if (best.score < required) continue;
    }

    const f0 = midiToFrequency(best.midi, a4);
    const frequency = best.fundamental || f0;
    notes.push({ midi: best.midi, frequency, cents: 1200 * Math.log2(frequency / f0), salience: best.score });

    // Take the note out of the spectrum. Its partials form a smooth envelope, so a partial that
    // sticks out above its neighbours also carries another note (an octave, a third whose
    // harmonic lands on the same frequency) and only the smooth part is removed.
    partials.length = 0;
    for (let h = 1; f0 * h <= top; h++) {
      const low = (f0 * h) / ratio;
      const high = f0 * h * ratio;
      const index = strongestWithin(peaks, residual, low, high);
      for (let i = lowerBound(peaks, low); i < peaks.length && peaks[i].frequency <= high; i++) if (i !== index) residual[i] = 0;
      partials[h] = index;
    }
    const amplitudes = partials.map((index) => (index >= 0 ? residual[index] : 0));
    for (let h = 1; h < partials.length; h++) {
      if (partials[h] < 0) continue;
      const own = amplitudes[h];
      const smooth = h === 1 || h === partials.length - 1 ? own : Math.min(own, SMOOTHNESS * ((amplitudes[h - 1] ?? 0) + (amplitudes[h + 1] ?? 0)));
      residual[partials[h]] = own - smooth;
    }
  }
  return notes.sort((a, b) => a.midi - b.midi);
}

/** Index of the first peak at or above `frequency`. */
export function lowerBound(peaks: ReadonlyArray<Peak>, frequency: number): number {
  let low = 0;
  let high = peaks.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (peaks[middle].frequency < frequency) low = middle + 1;
    else high = middle;
  }
  return low;
}

function strongestWithin(peaks: ReadonlyArray<Peak>, weights: ReadonlyArray<number>, low: number, high: number): number {
  let best = -1;
  for (let i = lowerBound(peaks, low); i < peaks.length && peaks[i].frequency <= high; i++) {
    if (weights[i] > 0 && (best < 0 || weights[i] > weights[best])) best = i;
  }
  return best;
}
