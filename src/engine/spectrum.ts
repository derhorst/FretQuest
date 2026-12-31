import { RealFFT } from './fft.ts';

/** A sinusoidal component of the spectrum. `amplitude` is linear (a full-scale sine is 1). */
export interface Peak {
  frequency: number;
  amplitude: number;
}

/**
 * Highest level, relative to a neighbouring peak, at which a Hann window side lobe can show up
 * at a given distance (in bins of the unpadded FFT). Peaks below that are artefacts of the
 * neighbour rather than partials of their own.
 */
const SIDE_LOBE_MASK: ReadonlyArray<readonly [distance: number, gain: number]> = [
  [2, 0.5],
  [3, 10 ** (-27 / 20)],
  [4, 10 ** (-37 / 20)],
  [5, 10 ** (-44 / 20)],
  [6, 10 ** (-50 / 20)],
  [8, 10 ** (-54 / 20)],
];

/** Width of the bands in which the noise floor is estimated, in bins. */
const NOISE_BAND_BINS = 64;
/**
 * A peak has to exceed the 12.5th percentile of its band by this factor. For noise that
 * percentile is about half the RMS level per bin, so the limit is around 4.5 sigma.
 */
const NOISE_FACTOR = 8.5;

/** Hann-windowed magnitude spectrum with sinusoidal peak picking. */
export class Spectrum {
  readonly windowSize: number;
  readonly sampleRate: number;
  readonly fftSize: number;
  /** Frequency distance between two entries of `magnitudes`. */
  readonly binHz: number;
  /** Linear magnitudes for bins 0..fftSize/2, valid after `compute`. */
  readonly magnitudes: Float32Array;
  private readonly fft: RealFFT;
  private readonly window: Float64Array;
  private readonly input: Float64Array;
  /** Number of samples the last `compute` actually looked at. */
  private activeSize: number;

  constructor(windowSize: number, sampleRate: number, zeroPadding = 1) {
    this.windowSize = windowSize;
    this.sampleRate = sampleRate;
    this.fftSize = windowSize * zeroPadding;
    this.binHz = sampleRate / this.fftSize;
    this.fft = new RealFFT(this.fftSize);
    this.input = new Float64Array(this.fftSize);
    this.magnitudes = new Float32Array(this.fftSize / 2 + 1);
    this.window = new Float64Array(windowSize);
    for (let i = 0; i < windowSize; i++) this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / windowSize);
    this.activeSize = windowSize;
  }

  /**
   * Analyses `windowSize` samples of `samples` starting at `offset`.
   *
   * With `length` below `windowSize` only the newest `length` samples are used, under a window
   * of that length. That is how the analysis looks at nothing but the sound since an attack; the
   * price is resolution, which is that of a window `length` long.
   */
  compute(samples: Float32Array, offset = 0, length = this.windowSize): void {
    const { windowSize, window, input, magnitudes } = this;
    const active = Math.max(16, Math.min(windowSize, Math.round(length)));
    const start = offset + windowSize - active;
    let mean = 0;
    for (let i = 0; i < active; i++) mean += samples[start + i];
    mean /= active;
    const step = windowSize / active;
    let sum = 0;
    for (let i = 0; i < active; i++) {
      const weight = window[Math.floor(i * step)];
      sum += weight;
      input[i] = (samples[start + i] - mean) * weight;
    }
    input.fill(0, active);
    this.fft.forward(input);
    const { re, im } = this.fft;
    const scale = 2 / sum;
    for (let i = 0; i < magnitudes.length; i++) magnitudes[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) * scale;
    this.activeSize = active;
  }

  /** Sum of the squared magnitudes between two frequencies; comparable across window sizes. */
  bandEnergy(minFrequency: number, maxFrequency: number): number {
    const { magnitudes, binHz } = this;
    const first = Math.max(1, Math.round(minFrequency / binHz));
    const last = Math.min(magnitudes.length - 1, Math.round(maxFrequency / binHz));
    let sum = 0;
    for (let k = first; k <= last; k++) sum += magnitudes[k] * magnitudes[k];
    // A shorter window spreads a sinusoid over proportionally more bins, so the sum is scaled
    // by the resolution of the window that was used.
    return (sum * binHz * this.activeSize) / this.fftSize;
  }

  /**
   * Local maxima of the spectrum between the two frequencies, refined by parabolic interpolation
   * and sorted by frequency. Peaks more than `rangeDb` below the strongest one are dropped, and
   * so are peaks that do not stand out from the noise around them.
   */
  findPeaks(minFrequency: number, maxFrequency: number, rangeDb = 60, maxPeaks = 96, noiseFactor = NOISE_FACTOR): Peak[] {
    const { magnitudes, binHz } = this;
    const first = Math.max(2, Math.floor(minFrequency / binHz));
    const last = Math.min(magnitudes.length - 3, Math.ceil(maxFrequency / binHz));
    let max = 0;
    for (let k = first; k <= last; k++) if (magnitudes[k] > max) max = magnitudes[k];
    if (max <= 0) return [];
    const floor = max * 10 ** (-rangeDb / 20);

    // Local noise floor: a low percentile of each band sits in the valleys between partials. A
    // sinusoid towers above it, whereas the peaks of noise (hiss, pick attack, strumming hand)
    // are only a few times higher and are rejected.
    // Partials are as wide as the window that was used is short; the bands widen with them.
    const bands = Math.max(1, Math.round((last - first + 1) / ((NOISE_BAND_BINS * this.fftSize) / this.activeSize)));
    const bandBins = Math.ceil((last - first + 1) / bands);
    const noise = new Float32Array(bands);
    for (let band = 0; band < bands; band++) {
      const from = first + band * bandBins;
      const sorted = magnitudes.slice(from, Math.min(last + 1, from + bandBins)).sort();
      noise[band] = sorted[sorted.length >> 3] * noiseFactor;
    }

    let peaks: Peak[] = [];
    for (let k = first; k <= last; k++) {
      const value = magnitudes[k];
      if (value <= floor || value <= magnitudes[k - 1] || value < magnitudes[k + 1]) continue;
      if (value < noise[Math.min(bands - 1, Math.floor((k - first) / bandBins))]) continue;
      const a = Math.log(magnitudes[k - 1] + 1e-12);
      const b = Math.log(value + 1e-12);
      const c = Math.log(magnitudes[k + 1] + 1e-12);
      const denominator = a - 2 * b + c;
      const shift = denominator === 0 ? 0 : (0.5 * (a - c)) / denominator;
      peaks.push({ frequency: (k + shift) * binHz, amplitude: Math.exp(b - 0.25 * (a - c) * shift) });
    }

    const unpaddedBinHz = this.sampleRate / this.activeSize;
    const reach = SIDE_LOBE_MASK[SIDE_LOBE_MASK.length - 1][0] * unpaddedBinHz;
    peaks = peaks.filter((peak, index) => {
      for (const direction of [-1, 1]) {
        for (let j = index + direction; j >= 0 && j < peaks.length; j += direction) {
          const other = peaks[j];
          const distance = Math.abs(other.frequency - peak.frequency);
          if (distance > reach) break;
          if (other.amplitude <= peak.amplitude) continue;
          const bins = distance / unpaddedBinHz;
          for (const [limit, gain] of SIDE_LOBE_MASK) {
            if (bins < limit) {
              if (peak.amplitude < other.amplitude * gain) return false;
              break;
            }
          }
        }
      }
      return true;
    });

    if (peaks.length > maxPeaks) {
      const cutoff = peaks.map((peak) => peak.amplitude).sort((x, y) => y - x)[maxPeaks - 1];
      peaks = peaks.filter((peak) => peak.amplitude >= cutoff);
    }
    return peaks;
  }
}
