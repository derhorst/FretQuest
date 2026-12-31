import type { Frame, GuitarAnalyzer } from '../src/engine/index.ts';

/** Feeds a signal in audio-callback sized blocks and collects the frames. */
export function run(analyzer: GuitarAnalyzer, signal: Float32Array, blockSize = 128): Frame[] {
  const frames: Frame[] = [];
  for (let i = 0; i < signal.length; i += blockSize) frames.push(...analyzer.push(signal.subarray(i, i + blockSize)));
  return frames;
}

/** Most frequent value and the share of the entries that have it. */
export function mode<T>(values: ReadonlyArray<T>): [value: T | undefined, share: number] {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: T | undefined;
  let bestCount = 0;
  for (const [value, count] of counts) if (count > bestCount) [best, bestCount] = [value, count];
  return [best, values.length ? bestCount / values.length : 0];
}

export function between(frames: ReadonlyArray<Frame>, from: number, to: number): Frame[] {
  return frames.filter((frame) => frame.time >= from && frame.time <= to);
}
