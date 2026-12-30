/** Synthetic plucked strings for the tests: decaying, slightly inharmonic partials plus pick noise. */

export interface PluckOptions {
  sampleRate?: number;
  /** Seconds. */
  duration?: number;
  amplitude?: number;
  /** Where the string is plucked, as a fraction of its length; shapes the harmonic spectrum. */
  pluckPosition?: number;
  detuneCents?: number;
  inharmonicity?: number;
  /** Gain of the first partial, to imitate small microphones that lose the low fundamentals. */
  fundamentalGain?: number;
  a4?: number;
  seed?: number;
}

export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pluck(midi: number, options: PluckOptions = {}): Float32Array {
  const sampleRate = options.sampleRate ?? 48000;
  const length = Math.round((options.duration ?? 0.6) * sampleRate);
  const amplitude = options.amplitude ?? 0.3;
  const position = options.pluckPosition ?? 0.17;
  const stiffness = options.inharmonicity ?? 4e-5;
  const next = random(options.seed ?? midi * 7919);
  const f0 = (options.a4 ?? 440) * 2 ** ((midi - 69 + (options.detuneCents ?? 0) / 100) / 12);
  const out = new Float64Array(length);

  for (let h = 1; h <= 40; h++) {
    const frequency = f0 * h * Math.sqrt(1 + stiffness * h * h);
    if (frequency > Math.min(7000, sampleRate * 0.45)) break;
    let gain = (amplitude * Math.abs(Math.sin(Math.PI * h * position))) / h ** 1.2;
    if (h === 1) gain *= options.fundamentalGain ?? 1;
    const decay = Math.exp(-1 / (sampleRate * (1.4 / (1 + 0.15 * h))));
    const omega = (2 * Math.PI * frequency) / sampleRate;
    const cos = Math.cos(omega) * decay;
    const sin = Math.sin(omega) * decay;
    const phase = next() * 2 * Math.PI;
    let re = Math.cos(phase) * gain;
    let im = Math.sin(phase) * gain;
    for (let i = 0; i < length; i++) {
      out[i] += im;
      const r = re * cos - im * sin;
      im = re * sin + im * cos;
      re = r;
    }
  }

  const attack = Math.round(0.003 * sampleRate);
  const result = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const pick = i < attack * 2 ? (next() * 2 - 1) * amplitude * 0.3 * (1 - i / (attack * 2)) : 0;
    result[i] = out[i] * Math.min(1, i / attack) + pick;
  }
  return result;
}

/** Mixes parts that start at the given times and adds a noise floor. */
export function mix(parts: ReadonlyArray<{ samples: Float32Array; at?: number }>, options: { sampleRate?: number; duration?: number; noiseDb?: number } = {}): Float32Array {
  const sampleRate = options.sampleRate ?? 48000;
  const length =
    options.duration !== undefined
      ? Math.round(options.duration * sampleRate)
      : Math.max(...parts.map((part) => Math.round((part.at ?? 0) * sampleRate) + part.samples.length));
  const out = new Float32Array(length);
  for (const part of parts) {
    const start = Math.round((part.at ?? 0) * sampleRate);
    for (let i = 0; i < part.samples.length && start + i < length; i++) out[start + i] += part.samples[i];
  }
  const noise = 10 ** ((options.noiseDb ?? -70) / 20);
  const next = random(length);
  for (let i = 0; i < length; i++) out[i] += (next() * 2 - 1) * noise;
  return out;
}

/** A strummed chord: the notes start a few milliseconds apart, as with a downstroke. */
export function strum(notes: ReadonlyArray<number>, options: PluckOptions & { at?: number; spread?: number; noiseDb?: number } = {}): Float32Array {
  const spread = options.spread ?? 0.008;
  const at = options.at ?? 0.05;
  return mix(
    notes.map((midi, index) => ({
      samples: pluck(midi, { ...options, amplitude: (options.amplitude ?? 0.3) / Math.sqrt(notes.length), seed: (options.seed ?? 1) * 31 + index * 101 + midi }),
      at: at + index * spread,
    })),
    { sampleRate: options.sampleRate, noiseDb: options.noiseDb },
  );
}
