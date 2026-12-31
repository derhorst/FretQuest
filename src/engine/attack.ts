import { midiToFrequency } from './music.ts';
import type { Peak } from './spectrum.ts';

/** Amplitude of the strongest peak within a third of a semitone of `frequency`, or 0. */
export function strongestNear(peaks: ReadonlyArray<Peak>, frequency: number): number {
  const low = frequency / 1.02;
  const high = frequency * 1.02;
  let best = 0;
  for (const peak of peaks) {
    if (peak.frequency > high) break;
    if (peak.frequency >= low && peak.amplitude > best) best = peak.amplitude;
  }
  return best;
}

// Subtraction can leave a single loud overtone when two ringing strings drift
// out of phase. Look for independent support before scoring the residual.
export function hasPluck(peaks: Peak[], fresh: Peak[], before: Peak[], frequency: number, minimumDb: number): boolean {
  const floor = 10 ** (minimumDb / 20);
  let prior = 0;
  for (const peak of before) prior = Math.max(prior, peak.amplitude);
  if (prior < floor) return fresh.some(p => p.amplitude >= floor);
  const fundamental = strongestNear(fresh, frequency);
  const old = strongestNear(before, frequency);
  // A soft repick of a treble string can replace a louder note. attackPeaks
  // already checks the upper partials before restoring this fundamental.
  const current = strongestNear(peaks, frequency);
  if (frequency >= 260 && fundamental === current && old > 0 && fundamental >= floor) {
    if (current < old * 0.8) return true;
    if (current <= old * 1.25) return false;
  }
  // A quiet treble pick can cancel part of an overlapping bass harmonic.
  if (frequency >= 260 && current > old * 1.5 && fundamental >= Math.max(floor, prior * 0.09)) return true;
  const threshold = Math.max(floor, prior * 0.12);
  const second = strongestNear(fresh, 2 * frequency);
  const third = strongestNear(fresh, 3 * frequency);
  if (fundamental < threshold) return second >= threshold && third >= threshold;
  if (old < fundamental * 0.5 && fundamental >= prior * 0.35) return true;
  return Math.max(second, third) >= threshold * 0.7 || strongestNear(fresh, 4 * frequency) >= threshold;
}

// A quieter pick may damp an already ringing treble string. Require a concerted
// drop across its own upper harmonics, not just a fading bass overtone.
function repicked(peaks: Peak[], before: Peak[], fresh: Peak[], f: number, previous: number) {
  if (before.some(p => p.amplitude > previous * 1.1)) return false;
  const rival = fresh.some(p => p.frequency < 2.2 * f && p.amplitude > previous * 0.1 &&
    Math.abs(p.frequency / f - Math.round(p.frequency / f)) > 0.04 &&
    !strongestNear(before, p.frequency) && !strongestNear(before, p.frequency / 3));
  if (rival || strongestNear(peaks, 2 * f) >= strongestNear(before, 2 * f)) return false;
  const falling = [4, 5, 6, 7, 8, 9, 10].filter(h => {
    const prior = strongestNear(before, h * f);
    return prior > previous * 0.025 && strongestNear(peaks, h * f) < prior * 0.66;
  });
  return falling.length >= 3;
}

export function attackPeaks(peaks: Peak[], before: Peak[], notes: number[], a4: number, age: number): Peak[] {
  const fresh: Peak[] = [];
  for (const peak of peaks) {
    const prior = strongestNear(before, peak.frequency);
    if (peak.amplitude > 1.25 * prior) fresh.push({ frequency: peak.frequency, amplitude: peak.amplitude - prior });
  }
  if (!before.length) return fresh;
  const restored: Peak[] = [];
  for (const midi of notes) {
    const f = midiToFrequency(midi, a4);
    if (f < 260 || strongestNear(fresh, f)) continue;
    const amplitude = strongestNear(peaks, f);
    if (!amplitude) continue;
    const old = strongestNear(before, f);
    const single = notes.length === 1;
    if (single) {
      // A lower string changing at the same time can explain the same partials.
      if (fresh.some(p => p.frequency < 0.95 * f && p.amplitude > 0.2 * amplitude)) continue;
      if (old && (age > 0.15 || before.some(p => {
        if (p.frequency >= 0.7 * f || p.amplitude < old * 0.42) return false;
        const ratio = strongestNear(peaks, p.frequency) / p.amplitude;
        return ratio > 1.06 || ratio < 0.7;
      }))) continue;
    }
    // A fundamental can partially cancel a ringing harmonic (e.g. high e over
    // low E). Keep the measured peak if two upper partials independently rose.
    const rising = [2,3,4,5,6,7,8].filter(h => strongestNear(fresh, f*h) > amplitude * 0.025);
    if (rising.length < 2 && !(single && age >= 0.07 && amplitude < old * 0.8 && repicked(peaks, before, fresh, f, old))) continue;
    const peak = peaks.find(p => p.amplitude === amplitude && Math.abs(p.frequency/f-1) < 0.021);
    if (peak) restored.push(peak);
  }
  return restored.length ? [...fresh, ...restored].sort((a,b) => a.frequency-b.frequency) : fresh;
}
