/**
 * Low-pass filters a stream and keeps every `factor`-th sample. Frequencies up to `passband`
 * survive unchanged and nothing aliases back into that band, which is all the low-register
 * spectrum needs.
 */
export class Decimator {
  readonly factor: number;
  readonly outputRate: number;
  private readonly taps: Float64Array;
  private readonly history: Float32Array;
  private position = 0;
  private phase = 0;
  private scratch = new Float32Array(64);

  constructor(sampleRate: number, factor: number, passband: number) {
    this.factor = factor;
    this.outputRate = sampleRate / factor;
    const stopband = this.outputRate - passband;
    if (stopband <= passband) throw new RangeError('Decimation factor is too large for the passband');
    // Blackman-windowed sinc: about 74 dB of stop band attenuation.
    let length = Math.ceil((5.6 * sampleRate) / (stopband - passband));
    if (length % 2 === 0) length++;
    const cutoff = (passband + stopband) / 2 / sampleRate;
    const middle = (length - 1) / 2;
    this.taps = new Float64Array(length);
    let sum = 0;
    for (let i = 0; i < length; i++) {
      const x = i - middle;
      const sinc = x === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * x) / (Math.PI * x);
      const window = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1)) + 0.08 * Math.cos((4 * Math.PI * i) / (length - 1));
      this.taps[i] = sinc * window;
      sum += this.taps[i];
    }
    for (let i = 0; i < length; i++) this.taps[i] /= sum;
    this.history = new Float32Array(length);
  }

  /** Consumes `count` samples of `input` from `start`, shifting the results into the end of `output`. */
  process(input: Float32Array, start: number, count: number, output: Float32Array): void {
    const { taps, history, factor } = this;
    const length = taps.length;
    const needed = Math.ceil(count / factor) + 1;
    if (this.scratch.length < needed) this.scratch = new Float32Array(needed);
    const scratch = this.scratch;
    let produced = 0;
    for (let i = 0; i < count; i++) {
      history[this.position] = input[start + i];
      this.position = this.position + 1 === length ? 0 : this.position + 1;
      if (++this.phase < factor) continue;
      this.phase = 0;
      // `position` now points at the oldest sample; the filter is symmetric, so order is irrelevant.
      let sum = 0;
      let tap = 0;
      for (let j = this.position; j < length; j++) sum += history[j] * taps[tap++];
      for (let j = 0; j < this.position; j++) sum += history[j] * taps[tap++];
      scratch[produced++] = sum;
    }
    if (produced === 0) return;
    if (produced >= output.length) {
      output.set(scratch.subarray(produced - output.length, produced));
    } else {
      output.copyWithin(0, produced);
      output.set(scratch.subarray(0, produced), output.length - produced);
    }
  }

  reset(): void {
    this.history.fill(0);
    this.position = 0;
    this.phase = 0;
  }
}
