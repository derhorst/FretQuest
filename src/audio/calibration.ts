import {clickFrequency} from './count-in.ts';

// Both methods compare audio-thread timestamps on the same clock.
export const CALIBRATION_LEAD_IN = 2;
export const CALIBRATION_BEATS = CALIBRATION_LEAD_IN + 8;
export const CALIBRATION_BEAT = 0.8;
export const SPEAKER_BEATS = 6;
export const SPEAKER_BEAT = 0.65;
export const MAX_DELAY = 0.5;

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
  | { ok: false; reason: 'tooFew' | 'scattered' | 'range'; spread: number; count: number };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The latency is the median of the delays: a few fumbled attacks do not move it. The spread is
 * the median distance from it and tells how far the result can be trusted.
 */
export function evaluateTaps(offsets: ReadonlyArray<number>, automatic=false): CalibrationResult {
  const count = offsets.length;
  if (count < (automatic ? 4 : MIN_TAPS)) return { ok: false, reason: 'tooFew', spread: 0, count };
  const centre = median([...offsets]);
  const spread = median(offsets.map((offset) => Math.abs(offset - centre)));
  if (!Number.isFinite(centre) || centre > MAX_DELAY) return { ok: false, reason: 'range', spread, count };
  const consistent = offsets.filter(offset => Math.abs(offset - centre) <= 0.02);
  if (spread > MAX_SPREAD || (automatic && consistent.length < 4)) return { ok: false, reason: 'scattered', spread, count };
  return { ok: true, latency: Math.max(0, centre), spread, count };
}

/**
 * Look for the alternating metronome tones in the incoming ~10 ms blocks.
 * Retain only their levels and times. A new, short peak must dominate both
 * the rest of the spectrum and the background at this particular frequency.
 */
export class SpeakerClicks {
  private readonly levels = Array.from({length:SPEAKER_BEATS},()=>[] as {time:number;level:number}[]);

  add(samples:Float32Array, end:number, rate:number) {
    const time=end-samples.length/(2*rate);
    const index=Math.floor((time+.06)/SPEAKER_BEAT);
    const blocks=this.levels[index];
    if(!blocks)return;
    const omega=2*Math.PI*clickFrequency(index%2===0)/rate;
    const coeff=2*Math.cos(omega);
    let a=0,b=0,energy=0;
    for(const sample of samples){
      const next=sample+coeff*a-b;
      b=a;
      a=next;
      energy+=sample*sample;
    }
    const power=2*(a*a+b*b-coeff*a*b)/samples.length;
    const level=power>energy*.3?Math.sqrt(power/samples.length):0;
    blocks.push({time:time-index*SPEAKER_BEAT,level});
  }

  get taps(){
    return this.levels.flatMap((blocks,index)=>{
      if(blocks.length<5)return [];
      const peak=blocks.reduce((a,b)=>a.level>b.level?a:b);
      if(peak.time<-.005 || peak.time>MAX_DELAY+.02 ||
        peak.level<Math.max(.0003,median(blocks.map(b=>b.level))*5))return [];
      return [{index,offset:peak.time}];
    });
  }
}
