import {tr} from '../i18n/i18n.ts';
/**
 * Measuring the input latency: the player hears a click track and strikes a string on every
 * click. How late the attacks arrive, on average, is what the tempo mode has to allow for.
 *
 * The click track is played by alphaTab, like the pieces themselves, so the measurement covers
 * the whole chain the tempo mode uses: audio output, the way to the ear, the player, the
 * microphone and the attack detection.
 */

export const CALIBRATION_BPM = 75;
/** Clicks in the track. */
export const CALIBRATION_BEATS = 16;
/** Clicks at the start that are only listened to. */
export const CALIBRATION_LEAD_IN = 4;
/** Seconds between two clicks. */
export const CALIBRATION_BEAT = 60 / CALIBRATION_BPM;

/** Four bars of rests; the clicks are alphaTab's metronome. */
export const CALIBRATION_TEX = `\\tempo ${CALIBRATION_BPM}
\\track "${tr('Click')}" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2)
r.1 | r.1 | r.1 | r.1 |
`;

/** An attack may come this much before its click (anticipation) ... */
const EARLY_LIMIT = 0.15;
/** ... and a measurement is only trusted if the attacks agree this well (median deviation). */
const MAX_SPREAD = 0.06;
const MIN_TAPS = 6;

/**
 * The click an attack belongs to and how far behind it the attack came. Latency only ever
 * delays, so an attack belongs to the last click before it, with a little room for a player who
 * is ahead of the beat.
 */
export function clickOf(songTime: number, beat = CALIBRATION_BEAT): { index: number; offset: number } {
  const index = Math.floor((songTime + EARLY_LIMIT) / beat);
  return { index, offset: songTime - index * beat };
}

/** Collects one attack per click, leaving out the lead-in. */
export class TapCollector {
  private readonly taps = new Map<number, number>();

  /** `songTime`: position in the click track at which the attack was heard, in seconds. */
  add(songTime: number): void {
    const { index, offset } = clickOf(songTime);
    if (index < CALIBRATION_LEAD_IN || index >= CALIBRATION_BEATS || this.taps.has(index)) return;
    this.taps.set(index, offset);
  }

  get offsets(): number[] {
    return [...this.taps.values()];
  }

  /** Clicks that have an attack so far. */
  get clicks(): number[] {
    return [...this.taps.keys()];
  }

  clear(): void {
    this.taps.clear();
  }
}

export type CalibrationResult =
  | { ok: true; latency: number; spread: number; count: number }
  | { ok: false; reason: 'tooFew' | 'scattered'; spread: number; count: number };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The latency is the median of the delays: a few fumbled attacks do not move it. The spread is
 * the median distance from it and tells how far the result can be trusted.
 */
export function evaluateTaps(offsets: ReadonlyArray<number>): CalibrationResult {
  const count = offsets.length;
  if (count < MIN_TAPS) return { ok: false, reason: 'tooFew', spread: 0, count };
  const centre = median([...offsets]);
  const spread = median(offsets.map((offset) => Math.abs(offset - centre)));
  if (spread > MAX_SPREAD) return { ok: false, reason: 'scattered', spread, count };
  return { ok: true, latency: Math.max(0, centre), spread, count };
}
