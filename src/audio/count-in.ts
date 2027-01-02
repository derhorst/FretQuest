import type {TimeMap} from '../sync/sync.ts';

/** One bar at the recorded tempo. Group compound metres into dotted beats. */
export function countPattern(numerator:number, denominator:number, seconds:number, speed:number, bpm:number){
  const compound=denominator===8 && numerator>=6 && numerator%3===0;
  const beats=compound?numerator/3:numerator;
  const nominal=60/bpm*4/denominator*numerator;
  // A pickup or an incomplete bar should not speed up the count.
  const length=seconds>=nominal*.65 && seconds<=nominal*1.5 ? seconds : nominal;
  return {beats,interval:length/beats/speed};
}

type Occurrence={masterBar:{
  timeSignatureNumerator:number;
  timeSignatureDenominator:number;
  tempoAutomations:readonly {value:number;ratioPosition:number}[];
}};

/** Match the bar at the paused media time, including repeated passes and tempo changes. */
export function recordingCountPattern(map:TimeMap,bars:readonly Occurrence[],position:number,speed:number,bpm:number){
  const count=Math.min(bars.length,map.bars.length-1);
  if(count<1)return;
  let start=map.media(map.bars[0].time);
  for(let i=0;i<count;i++){
    const end=map.media(map.bars[i+1].time);
    const bar=bars[i].masterBar;
    for(const change of bar.tempoAutomations){
      if(change.value>0 && start+change.ratioPosition*(end-start)<=Math.max(position,start))bpm=change.value;
    }
    if(position<end || i===count-1){
      // The next downbeat can follow extra bars in the recording. Measure
      // inside the written bar so the count-in follows the actual picking.
      const mid=(map.bars[i].time+map.bars[i+1].time)/2;
      return countPattern(bar.timeSignatureNumerator,bar.timeSignatureDenominator,2*(map.media(mid)-start),speed,bpm);
    }
    start=end;
  }
}

// Synth playback follows the current occurrence, including repeat visits and
// tempo changes within a bar. A pickup still gets a full bar of count-in.
type MidiBar={
  masterBar:Pick<Occurrence['masterBar'],'timeSignatureNumerator'|'timeSignatureDenominator'>;
  start:number;
  tempoChanges:readonly {tick:number;tempo:number}[];
};
export function midiCountPattern(bars:readonly MidiBar[],tick:number,speed:number,bpm:number){
  if(!bars.length)return;
  let at=0;
  for(let i=0;i<bars.length&&bars[i].start<=tick;i++){
    at=i;
    for(const change of bars[i].tempoChanges){
      if(change.tick<=tick&&change.tempo>0)bpm=change.tempo;
    }
  }
  const {timeSignatureNumerator:n,timeSignatureDenominator:d}=bars[at].masterBar;
  return countPattern(n,d,0,speed,bpm);
}

export const countLabel=(beat:number,beats:number)=>beat+' / '+beats;
export const defaultClickVolume=70;
export function clickLevel(volume:number){
  return Math.max(0,Math.min(100,Number.isFinite(volume)?volume:defaultClickVolume))/100;
}

export const clickFrequency=(accent:boolean)=>accent?1420:960;
export function scheduleClick(ctx:AudioContext,when:number,accent:boolean,volume=defaultClickVolume){
  const tone=ctx.createOscillator(), gain=ctx.createGain();
  tone.frequency.value=clickFrequency(accent);
  gain.gain.setValueAtTime(.0001,when);
  gain.gain.linearRampToValueAtTime(Math.max(.0001,clickLevel(volume)*(accent ? .62 : .44)),when+.002);
  gain.gain.exponentialRampToValueAtTime(.0001,when+.075);
  tone.connect(gain).connect(ctx.destination);
  tone.start(when);
  tone.stop(when+.08);
  return tone;
}

export function countIn(ctx:AudioContext,pattern:ReturnType<typeof countPattern>,show:(beat:number)=>void,done:()=>void,volume=defaultClickVolume){
  const timers:ReturnType<typeof setTimeout>[]=[];
  const nodes:OscillatorNode[]=[];
  const {beats,interval}=pattern;
  const start=ctx.currentTime+.05;
  for(let i=0;i<beats;i++){
    const when=start+i*interval;
    nodes.push(scheduleClick(ctx,when,i===0,volume));
    timers.push(setTimeout(()=>show(i+1),(when-ctx.currentTime)*1000));
  }
  timers.push(setTimeout(done,(start+beats*interval-ctx.currentTime)*1000));
  return ()=>{
    timers.forEach(id=>clearTimeout(id));
    nodes.forEach(node=>node.stop());
  };
}
