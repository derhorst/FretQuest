/** In-place radix-2 complex FFT with precomputed tables. */
export class FFT {
  readonly size: number;
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly reversed: Uint32Array;

  constructor(size: number) {
    if (size < 2 || (size & (size - 1)) !== 0) throw new RangeError(`FFT size must be a power of two, got ${size}`);
    this.size = size;
    const half = size >> 1;
    this.cos = new Float64Array(half);
    this.sin = new Float64Array(half);
    for (let i = 0; i < half; i++) {
      const angle = (2 * Math.PI * i) / size;
      this.cos[i] = Math.cos(angle);
      this.sin[i] = Math.sin(angle);
    }
    const bits = Math.log2(size);
    this.reversed = new Uint32Array(size);
    for (let i = 0; i < size; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.reversed[i] = r;
    }
  }

  transform(re: Float64Array, im: Float64Array, inverse = false): void {
    const n = this.size;
    const { cos, sin, reversed } = this;
    for (let i = 0; i < n; i++) {
      const j = reversed[i];
      if (j > i) {
        const tr = re[i];
        re[i] = re[j];
        re[j] = tr;
        const ti = im[i];
        im[i] = im[j];
        im[j] = ti;
      }
    }
    const sign = inverse ? 1 : -1;
    for (let length = 2; length <= n; length <<= 1) {
      const half = length >> 1;
      const step = n / length;
      for (let start = 0; start < n; start += length) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = cos[k];
          const wi = sign * sin[k];
          const a = start + j;
          const b = a + half;
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
      }
    }
    if (inverse) {
      for (let i = 0; i < n; i++) {
        re[i] /= n;
        im[i] /= n;
      }
    }
  }
}

/**
 * Forward FFT of a real signal, computed with a complex FFT of half the size. The result is the
 * lower half of the spectrum (bins 0..size/2), which is all a real signal has.
 */
export class RealFFT {
  readonly size: number;
  /** Real and imaginary parts of bins 0..size/2, valid after `forward`. */
  readonly re: Float64Array;
  readonly im: Float64Array;
  private readonly fft: FFT;
  private readonly zr: Float64Array;
  private readonly zi: Float64Array;
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;

  constructor(size: number) {
    if (size < 4 || (size & (size - 1)) !== 0) throw new RangeError(`FFT size must be a power of two, got ${size}`);
    this.size = size;
    const half = size >> 1;
    this.fft = new FFT(half);
    this.zr = new Float64Array(half);
    this.zi = new Float64Array(half);
    this.re = new Float64Array(half + 1);
    this.im = new Float64Array(half + 1);
    this.cos = new Float64Array(half + 1);
    this.sin = new Float64Array(half + 1);
    for (let k = 0; k <= half; k++) {
      this.cos[k] = Math.cos((2 * Math.PI * k) / size);
      this.sin[k] = Math.sin((2 * Math.PI * k) / size);
    }
  }

  forward(input: ArrayLike<number>): void {
    const { zr, zi, re, im, cos, sin } = this;
    const half = this.size >> 1;
    // Even samples become the real part and odd samples the imaginary part of a half-size signal.
    for (let n = 0; n < half; n++) {
      zr[n] = input[2 * n];
      zi[n] = input[2 * n + 1];
    }
    this.fft.transform(zr, zi);
    for (let k = 0; k <= half; k++) {
      const a = k === half ? 0 : k;
      const b = k === 0 ? 0 : half - k;
      const evenRe = 0.5 * (zr[a] + zr[b]);
      const evenIm = 0.5 * (zi[a] - zi[b]);
      const oddRe = 0.5 * (zr[a] - zr[b]);
      const oddIm = 0.5 * (zi[a] + zi[b]);
      re[k] = evenRe - oddRe * sin[k] + oddIm * cos[k];
      im[k] = evenIm - oddRe * cos[k] - oddIm * sin[k];
    }
  }
}

export function nextPowerOfTwo(value: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(2, value)));
}
