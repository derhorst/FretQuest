import { FFT, nextPowerOfTwo } from './fft.ts';

export interface OnsetOptions {
  /** How far the spectral flux must rise above its recent median. Lower is more sensitive. Default 1.8. */
  threshold?: number;
  /** Minimum time between two onsets in seconds. Default 0.05. */
  minInterval?: number;
  /** Signals below this level (dBFS) never trigger. Default -50. */
  minLevelDb?: number;
}

export interface OnsetResult {
  onset: boolean;
  /** Attack strength of this hop relative to the detection threshold (>= 1 on an onset). */
  strength: number;
  /** Broadband pick activity, including strokes within the onset cooldown. */
  picking: boolean;
  /** Fraction of the treble band with new energy, weighted by the local rise. */
  pickSpread?: number;
}

/**
 * Detects note attacks from the positive spectral flux of a short window (about 20 ms), so that
 * the timing is much tighter than the long window the pitch analysis needs.
 */
export class OnsetDetector {
  readonly size: number;
  private readonly fft: FFT;
  private readonly window: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly previous: Float32Array;
  private readonly current: Float32Array;
  private readonly history: number[] = [];
  private readonly firstBin: number;
  private readonly lastBin: number;
  private readonly pickBin: number;
  private readonly threshold: number;
  private readonly minInterval: number;
  private readonly minAmplitude: number;
  private lastOnset = -Infinity;
  private primed = false;

  constructor(sampleRate: number, options: OnsetOptions = {}) {
    this.size = nextPowerOfTwo(sampleRate * 0.02);
    this.fft = new FFT(this.size);
    this.re = new Float64Array(this.size);
    this.im = new Float64Array(this.size);
    this.window = new Float64Array(this.size);
    let sum = 0;
    for (let i = 0; i < this.size; i++) {
      this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / this.size);
      sum += this.window[i];
    }
    for (let i = 0; i < this.size; i++) this.window[i] *= 2 / sum;
    const binHz = sampleRate / this.size;
    this.pickBin = Math.ceil(3000 / binHz);
    this.firstBin = Math.max(1, Math.round(60 / binHz));
    this.lastBin = Math.min(this.size / 2 - 1, Math.round(8000 / binHz));
    this.previous = new Float32Array(this.size / 2);
    this.current = new Float32Array(this.size / 2);
    this.threshold = options.threshold ?? 1.8;
    this.minInterval = options.minInterval ?? 0.05;
    this.minAmplitude = 10 ** ((options.minLevelDb ?? -50) / 20);
  }

  /** Feeds the newest `size` samples ending at `end` (exclusive); `time` is the time of that end. */
  process(samples: Float32Array, end: number, time: number): OnsetResult {
    const { size, re, im, window, previous, current, history } = this;
    const start = end - size;
    let energy = 0;
    for (let i = 0; i < size; i++) {
      const x = samples[start + i];
      energy += x * x;
      re[i] = x * window[i];
    }
    im.fill(0);
    this.fft.transform(re, im);

    let flux = 0, pick = 0;
    for (let k = this.firstBin; k <= this.lastBin; k++) {
      const value = 1000 * Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      current[k] = value;
      // Compare against the neighbouring bins as well so that vibrato and bends do not count.
      const reference = Math.max(previous[k - 1], previous[k], previous[k + 1] ?? 0);
      if (value <= reference) continue;
      flux += Math.log1p((value - reference) / (1 + reference));
      // A quiet pick over a sustained chord lights up many previously quiet
      // treble bins. Cap each contribution so one moving overtone cannot trigger.
      if (k >= this.pickBin) pick += Math.min(1, (value - reference) / (reference + 0.03));
    }
    pick /= Math.max(1, this.lastBin - this.pickBin + 1);
    previous.set(current);
    flux /= this.lastBin - this.firstBin + 1;

    if (!this.primed) {
      this.primed = true;
      return { onset: false, strength: 0, picking: false, pickSpread: 0 };
    }
    const sorted = [...history].sort((a, b) => a - b);
    const median = sorted.length ? sorted[sorted.length >> 1] : 0;
    const limit = median * this.threshold + 0.04;
    history.push(flux);
    if (history.length > 24) history.shift();

    const loudEnough = Math.sqrt(energy / size) >= this.minAmplitude;
    const age = time - this.lastOnset;
    // Require some ordinary flux too. Suppress the quiet-pick path during
    // the noisy initial attack of a strum.
    const softPick = age >= 0.1 ? Math.min(flux / (0.22 * limit), pick / 0.155) : 0;
    const strength = Math.max(flux / limit, softPick);
    const onset = loudEnough && strength > 1 && age >= this.minInterval;
    if (onset) this.lastOnset = time;
    // Within a downstroke the later strings are quieter than the first.
    // Require both a broad treble rise and some overall spectral change.
    return { onset, strength, picking: loudEnough && pick >= 0.12 && flux >= 0.3 * limit, pickSpread: pick };
  }

  reset(): void {
    this.previous.fill(0);
    this.history.length = 0;
    this.lastOnset = -Infinity;
    this.primed = false;
  }
}
