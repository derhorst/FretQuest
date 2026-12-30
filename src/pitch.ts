import { RealFFT } from './fft.ts';

export interface PitchEstimate {
  /** Fundamental frequency in Hz. */
  frequency: number;
  /** 0..1, how periodic the signal is at that frequency. Clean single notes sit above 0.9. */
  clarity: number;
}

export interface PitchDetectorOptions {
  minFrequency: number;
  maxFrequency: number;
  /**
   * A period is accepted once its peak reaches this fraction of the strongest one. Lower values
   * favour shorter periods (octave-up errors), higher values favour longer ones. Default 0.9.
   */
  peakThreshold?: number;
}

/**
 * Monophonic pitch detector using the McLeod pitch method: the normalised square difference
 * function is computed through an FFT autocorrelation and the first sufficiently strong peak is
 * taken as the period.
 */
export class PitchDetector {
  readonly size: number;
  readonly sampleRate: number;
  private readonly fft: RealFFT;
  private readonly work: Float64Array;
  private readonly nsdf: Float64Array;
  private readonly minLag: number;
  private readonly maxLag: number;
  private readonly peakThreshold: number;

  constructor(size: number, sampleRate: number, options: PitchDetectorOptions) {
    this.size = size;
    this.sampleRate = sampleRate;
    this.fft = new RealFFT(size * 2);
    this.work = new Float64Array(size * 2);
    this.nsdf = new Float64Array(size >> 1);
    this.minLag = Math.max(2, Math.floor(sampleRate / options.maxFrequency));
    this.maxLag = Math.min((size >> 1) - 2, Math.ceil(sampleRate / options.minFrequency) + 1);
    this.peakThreshold = options.peakThreshold ?? 0.9;
  }

  /** Analyses `size` samples of `samples` starting at `offset`. */
  detect(samples: Float32Array, offset = 0): PitchEstimate | null {
    const { size, work, nsdf, minLag, maxLag } = this;
    const { re, im } = this.fft;
    let mean = 0;
    for (let i = 0; i < size; i++) mean += samples[offset + i];
    mean /= size;
    let energy = 0;
    for (let i = 0; i < size; i++) {
      const x = samples[offset + i] - mean;
      work[i] = x;
      energy += x * x;
    }
    if (energy < 1e-12) return null;
    work.fill(0, size);

    // Autocorrelation = inverse FFT of the power spectrum (zero padded, so no wrap-around). The
    // power spectrum is real and even, so its inverse is a forward transform divided by the size.
    this.fft.forward(work);
    const n = work.length;
    for (let k = 0; k <= size; k++) {
      const power = (re[k] * re[k] + im[k] * im[k]) / n;
      work[k] = power;
      if (k > 0 && k < size) work[n - k] = power;
    }
    this.fft.forward(work);

    // nsdf[lag] = 2 r[lag] / m[lag], with m updated incrementally from the sample energies.
    const lags = nsdf.length;
    let m = 2 * energy;
    nsdf[0] = 1;
    for (let lag = 1; lag < lags; lag++) {
      const head = samples[offset + lag - 1] - mean;
      const tail = samples[offset + size - lag] - mean;
      m -= head * head + tail * tail;
      nsdf[lag] = m > 1e-12 ? (2 * re[lag]) / m : 0;
    }

    // Skip the lobe around lag 0, then collect the highest point of every positive lobe.
    let lag = 1;
    while (lag < maxLag && nsdf[lag] > 0) lag++;
    let best = -1;
    let bestValue = 0;
    const keyLags: number[] = [];
    let lobeLag = -1;
    for (; lag <= maxLag; lag++) {
      const value = nsdf[lag];
      if (value > 0) {
        if (value > nsdf[lag - 1] && value >= nsdf[lag + 1] && (lobeLag < 0 || value > nsdf[lobeLag])) lobeLag = lag;
      } else if (lobeLag >= 0) {
        keyLags.push(lobeLag);
        lobeLag = -1;
      }
    }
    if (lobeLag >= 0) keyLags.push(lobeLag);

    let highest = 0;
    for (const key of keyLags) if (key >= minLag && nsdf[key] > highest) highest = nsdf[key];
    if (highest <= 0) return null;
    for (const key of keyLags) {
      if (key >= minLag && nsdf[key] >= this.peakThreshold * highest) {
        best = key;
        bestValue = nsdf[key];
        break;
      }
    }
    if (best < 0) return null;

    let [period, clarity] = interpolatePeak(nsdf, best);

    // Refine short periods on a later repetition of the same peak: the same absolute error in
    // lag is divided by the number of periods spanned.
    const multiple = Math.floor((lags - 3) / period);
    if (multiple >= 2) {
      const target = Math.round(period * multiple);
      let peak = target;
      for (let i = Math.max(1, target - 2); i <= Math.min(lags - 2, target + 2); i++) if (nsdf[i] > nsdf[peak]) peak = i;
      if (peak > 0 && peak < lags - 1 && nsdf[peak] > nsdf[peak - 1] && nsdf[peak] >= nsdf[peak + 1] && nsdf[peak] > 0.8 * bestValue) {
        const refined = interpolatePeak(nsdf, peak)[0] / multiple;
        if (Math.abs(refined - period) < 0.02 * period) period = refined;
      }
    }

    clarity = Math.max(0, Math.min(1, clarity));
    return { frequency: this.sampleRate / period, clarity };
  }
}

function interpolatePeak(values: Float64Array, index: number): [position: number, value: number] {
  const a = values[index - 1];
  const b = values[index];
  const c = values[index + 1];
  const denominator = a - 2 * b + c;
  if (denominator === 0) return [index, b];
  const shift = (0.5 * (a - c)) / denominator;
  return [index + shift, b - 0.25 * (a - c) * shift];
}
