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
      return countPattern(bar.timeSignatureNumerator,bar.timeSignatureDenominator,end-start,speed,bpm);
    }
    start=end;
  }
}

export function scheduleClick(ctx:AudioContext,when:number,accent:boolean){
  const tone=ctx.createOscillator(), gain=ctx.createGain();
  tone.frequency.value=accent?1420:960;
  gain.gain.setValueAtTime(.0001,when);
  gain.gain.linearRampToValueAtTime(accent ? .16 : .11,when+.002);
  gain.gain.exponentialRampToValueAtTime(.0001,when+.075);
  tone.connect(gain).connect(ctx.destination);
  tone.start(when);
  tone.stop(when+.08);
  return tone;
}

export function countIn(ctx:AudioContext,pattern:ReturnType<typeof countPattern>,show:(beat:number)=>void,done:()=>void){
  const timers:ReturnType<typeof setTimeout>[]=[];
  const nodes:OscillatorNode[]=[];
  const {beats,interval}=pattern;
  const start=ctx.currentTime+.05;
  for(let i=0;i<beats;i++){
    const when=start+i*interval;
    nodes.push(scheduleClick(ctx,when,i===0));
    timers.push(setTimeout(()=>show(i+1),(when-ctx.currentTime)*1000));
  }
  timers.push(setTimeout(done,(start+beats*interval-ctx.currentTime)*1000));
  return ()=>{
    timers.forEach(id=>clearTimeout(id));
    nodes.forEach(node=>node.stop());
  };
}
