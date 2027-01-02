import {validExtraBars,type Anchor} from './anchors.ts';
export type {Anchor} from './anchors.ts';

export const validTranspose=(n:number)=>Number.isInteger(n)&&n>=-5&&n<=6;

function additionalBars(a:Anchor,b?:Anchor){
  return a.extraBars && b?.bar===a.bar+1 && b.confidence!==undefined ? a.extraBars : 0;
}

export interface Bar {
  label: string;
  time: number;
}

/** Fixed bar starts in performance order. Unpinned beats follow the score's tempo map. */
export class TimeMap {
  readonly bars: Bar[];
  readonly duration: number;
  anchors: Anchor[] = [];
  meter?: import('./meter.ts').Meter;
  /** Semitones relative to the sounding score, after its written capo. */
  transpose=0;

  get hasSync() { return this.anchors.length > 0; }

  constructor(bars: Bar[], duration: number) {
    this.bars = bars;
    this.duration = duration;
  }

  /** Old maps could contain zero-length bars. Keep manual positions and the
   * outer bounds, but discard the automatic fit to the shortened score. */
  restore(data: unknown):boolean {
    if (!Array.isArray(data)) throw new Error('Invalid mapping');
    const legacy=data.some(a=>a?.skipped===true);
    const next:Anchor[]=[];
    for (const point of data) {
      if(legacy && (point?.skipped===true || (Number.isFinite(point?.confidence) &&
        point.bar!==0 && point.bar!==this.bars.length-1))) continue;
      if (!point || !Number.isInteger(point.bar) || !this.bars[point.bar] ||
        !Number.isFinite(point.seconds) || point.seconds<0 || point.seconds>this.duration ||
        point.bar <= (next.at(-1)?.bar ?? -1) || point.seconds <= (next.at(-1)?.seconds ?? -1))
        throw new Error('Invalid anchor');
      const {bar,seconds,confidence}=point;
      const anchor:Anchor={bar,seconds};
      if(Number.isFinite(confidence)){
        anchor.confidence=legacy ? .5 : confidence;
        if(!legacy && point.uncertain===true) anchor.uncertain=true;
        if(!legacy && validExtraBars(point.extraBars)){
          anchor.extraBars=point.extraBars;
          if(typeof point.repeatBar==='boolean')anchor.repeatBar=point.repeatBar;
        }
      }
      if(anchor.confidence===undefined && Number.isFinite(point.scoreOrigin)) anchor.scoreOrigin=point.scoreOrigin;
      next.push(anchor);
    }
    this.anchors=next;
    return legacy;
  }

  /** Compare against the written tempo map, including its tempo changes. */
  firstTempoAnomaly(flexible=new Set<number>()):Bar | undefined {
    if(this.anchors.length<4) return;
    const rates=this.bars.slice(1).map((b,i)=>{
      const start=this.bars[i].time;
      return (this.media(b.time)-this.media(start))/(b.time-start);
    });
    const median=[...rates].sort((a,b)=>a-b)[Math.floor(rates.length/2)];
    const index=rates.findIndex((r,i)=>!flexible.has(i) && !flexible.has(i+1) && (r<median*.75 || r>median*1.35));
    return index<0 ? undefined : this.bars[index];
  }

  pin(bar: number, seconds: number, fromScore=false): boolean {
    if (!Number.isInteger(bar) || !this.bars[bar] || !Number.isFinite(seconds) || seconds < 0 || seconds > this.duration) return false;
    // Keep compatible proposals until the worker has a replacement, even on cancellation.
    const others = this.anchors.filter(a => a.bar !== bar &&
      (a.confidence === undefined || (a.bar < bar ? a.seconds < seconds : a.seconds > seconds)));
    if (others.some(a => a.bar < bar ? a.seconds >= seconds : a.seconds <= seconds)) return false;
    const anchor:Anchor={bar,seconds};
    const origin=this.anchors.find(a=>a.bar===bar)?.scoreOrigin;
    if(origin!==undefined || fromScore) anchor.scoreOrigin=origin??this.media(this.bars[bar].time);
    const next=[...others,anchor];
    this.anchors=next.sort((a,b)=>a.bar-b.bar);
    return true;
  }

  /** Matched repeats share one printed bar and one practice history entry. */
  repeatedBars(){
    const result=new Map<number,{start:number;span:number;count:number}>();
    for(let i=0;i<this.anchors.length;i++){
      const a=this.anchors[i],b=this.anchors[i+1];
      if(!a.repeatBar)continue;
      const extra=additionalBars(a,b);
      if(extra)result.set(a.bar,{start:a.seconds,span:(b.seconds-a.seconds)/(1+extra),count:1+extra});
    }
    return result;
  }

  /** Intervals where the backing plays without a corresponding score event. */
  recordingGaps(){
    const gaps:{from:number;to:number}[]=[];
    for(let i=0;i<this.anchors.length;i++){
      const a=this.anchors[i],b=this.anchors[i+1];
      const extra=additionalBars(a,b);
      if(extra && !a.repeatBar)gaps.push({from:a.seconds+(b.seconds-a.seconds)/(1+extra),to:b.seconds});
    }
    return gaps;
  }

  media(time: number): number {
    const anchors = this.anchors;
    if (!anchors.length) return time * Math.min(1, this.duration / this.bars[this.bars.length - 1].time);
    if (anchors.length === 1) return time + anchors[0].seconds - this.bars[anchors[0].bar].time;
    let low = 1, high = anchors.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.bars[anchors[mid].bar].time < time) low = mid + 1;
      else high = mid;
    }
    const a = anchors[low - 1], b = anchors[low];
    const start = this.bars[a.bar].time;
    if(time===this.bars[b.bar].time) return b.seconds;
    // Map the first pass at playing tempo. Repeated passes are expanded
    // separately so exact written bar boundaries still map to downbeats.
    const extra=additionalBars(a,b);
    const end=this.bars[b.bar].time;
    const rate=(b.seconds-a.seconds)/(end-start)/(1+extra);
    return time>end ? b.seconds+(time-end)*rate : a.seconds+(time-start)*rate;
  }
}

/** Cache peaks of all channels. The canvas only needs to scan the visible buckets. */
export function peaks(buffer: Pick<AudioBuffer,'sampleRate'|'length'|'numberOfChannels'|'getChannelData'>) {
  const size = Math.max(1, Math.floor(buffer.sampleRate / 400));
  const values = new Float32Array(Math.ceil(buffer.length / size));
  let max = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let k = 0; k < values.length; k++) {
      const end = Math.min(data.length,(k + 1) * size);
      let value = values[k];
      for (let i = k * size; i < end; i++) value = Math.max(value, Math.abs(data[i]));
      values[k] = value;
      max = Math.max(max, value);
    }
  }
  if (max) for (let i = 0; i < values.length; i++) values[i] /= max;
  return values;
}
