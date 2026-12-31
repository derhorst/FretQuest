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

// Measure a single frequency in a Hann window. Use the same time origin
// on both sides of the pick so a freely ringing string keeps its phase.
function component(samples: Float32Array, start: number, size: number, omega: number) {
  let re = 0, im = 0;
  for (let i = 0; i < size; i++) {
    const t = start + i;
    const sample = samples[t] * (1 - Math.cos(2 * Math.PI * i / size));
    re += sample * Math.cos(omega * t);
    im += sample * Math.sin(omega * t);
  }
  return { amplitude: 2 * Math.hypot(re, im) / size, phase: Math.atan2(im, re) };
}

// Treat phase differences below roughly a tenth of a cycle as drift.
const PHASE_AGREEMENT = 0.8;

/** Estimate a common rise in recording level from the other ringing strings. */
export function ringingGain(peaks: Peak[], before: Peak[], frequency?: number): number {
  const strongest = Math.max(...before.map(p => p.amplitude));
  const gains = before.filter(p => p.frequency < 500 && p.amplitude > strongest * 0.15 &&
    (!frequency || Math.abs(p.frequency / frequency - Math.round(p.frequency / frequency)) > 0.09))
    .map(p => strongestNear(peaks, p.frequency) / p.amplitude).sort((a, b) => a - b);
  return gains.length >= 3 ? Math.max(1, gains[Math.floor(gains.length / 2)]) : 1;
}

// Return the measured peak for a new stroke, false for a release, or
// undefined to use normal detection (including missing fundamentals).
export function stringRestart(peaks: Peak[], before: Peak[], frequency: number,
  samples: Float32Array, rate: number, age: number, gain: number): Peak | false | undefined {
  // On treble strings, overlapping bass harmonics can dominate the measured
  // phase. Keep the independent upper-partial test in hasPluck for those.
  if (frequency >= 260 || samples.length < 0.16 * rate) return;
  if (frequency > 155) {
    // Muting or repicking a lower string also resets its harmonics.
    for (const h of [2, 3]) {
      const lower = strongestNear(before, frequency / h);
      if (!lower) continue;
      const ratio = strongestNear(peaks, frequency / h) / lower;
      if (ratio < 0.83 || ratio > 1.1) return;
    }
  }
  // Give a pick time to settle. Don't let a later swell earn a hit.
  if (age < 0.095 || age > 0.13) return false;
  const near = (p: Peak) => Math.abs(p.frequency / frequency - 1) < 0.03;
  const root = peaks.find(near);
  const previousRoot = before.find(near);
  const omega = 2 * Math.PI * (previousRoot?.frequency ?? root?.frequency ?? frequency) / rate;
  const size = Math.round(0.063 * rate);
  const onset = samples.length - Math.round(age * rate);
  const early = component(samples, onset, size, omega);
  const now = component(samples, samples.length - size, size, omega);
  // A dull contact noise dies very quickly even while the chord stays loud.
  if (now.amplitude < early.amplitude * 0.6 || now.amplitude > early.amplitude * 1.5) return false;
  if (!root) return previousRoot ? false : undefined;
  // A neighbouring ringing string can bleed into the analysis window but
  // rotates out of phase at the target frequency.
  if (Math.cos(now.phase - early.phase) < PHASE_AGREEMENT) return false;
  if (before.some(p => p.amplitude > now.amplitude * 8)) return false;
  if (!previousRoot) {
    // A neighbouring bass can keep the fundamental band loud even after
    // contact noise dies away. Check the octave too if it was previously quiet.
    if (!strongestNear(before, frequency * 2)) {
      const start = component(samples, onset, size, 2 * omega);
      const tail = component(samples, samples.length - size, size, 2 * omega);
      if (start.amplitude > early.amplitude * 0.2 && tail.amplitude < start.amplitude * 0.5) return false;
    }
    return root;
  }
  const end = onset - Math.round(0.01 * rate);
  const previous = (w: number) => component(samples, Math.max(0, end - size), Math.min(end, size), w);
  const prior = previous(omega);
  if (now.amplitude < prior.amplitude * 0.2) return false;
  const shift = now.phase - prior.phase;
  const change = now.amplitude / (prior.amplitude * gain);
  if (Math.cos(shift) < PHASE_AGREEMENT || change > 1.25) return root;
  // A soft repick can land in phase. Require both a change in level and
  // a reset of the octave relative to the fundamental. Simple decay and
  // small tuning drifts preserve this phase relationship.
  if (change > 0.75 && change < 1.1) return false;
  const octave = component(samples, samples.length - size, size, 2 * omega);
  const oldOctave = previous(2 * omega);
  if (Math.min(octave.amplitude, oldOctave.amplitude) < prior.amplitude * 0.2) return false;
  return Math.cos(octave.phase - oldOctave.phase - 2 * shift) < PHASE_AGREEMENT && root;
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
    if (current < old * 0.7) return true;
    if (current <= old * 1.25) {
      // The open high e can coincide with the fourth harmonic of low E.
      // Look for independent, newly sounded upper partials of the high e.
      return [2, 3, 4, 5].filter(h => strongestNear(fresh, h * frequency) > current * 0.12).length >= 2;
    }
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

export function attackPeaks(peaks: Peak[], before: Peak[], notes: number[], a4: number, age: number, gain = 1, root?: Peak | false): Peak[] {
  const fresh: Peak[] = [];
  for (const peak of peaks) {
    // Keep a verified quiet repick in the normal tuning and extra-note checks.
    if (peak === root) {
      fresh.push(peak);
      continue;
    }
    const prior = strongestNear(before, peak.frequency) * gain;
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
