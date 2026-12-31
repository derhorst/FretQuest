import type { Anchor,Bar } from '../sync/sync.ts';
import type { EventNote } from '../sync/align.ts';

const median=(values:number[])=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];

/** A second, independent check on the DTW path. Repetitions give almost
 * indistinguishable paths. Match the next distinct phrase at the surrounding
 * tempo and interpolate through ambiguous bars only if this improves the fit.
 * Bar indices, event order and media samples are never changed. */
export function checkPhrases(bars:Bar[],events:EventNote[],anchors:Anchor[],
                              audio:Float32Array,hz:number,stride:number,duration:number){
  const count=bars.length-1;
  if(count<10 || anchors.length!==bars.length) return;
  const lengths=bars.slice(1).map((b,i)=>b.time-bars[i].time);
  const rates=lengths.map((len,i)=>(anchors[i+1].seconds-anchors[i].seconds)/len);
  const typical=median(rates);
  // A single short bar may be a pickup or a performance accent.
  const unstable=rates.map((r,i)=>(r<.76*typical && rates[i+1]<.76*typical) ||
                                  (r>1.32*typical && rates[i+1]>1.32*typical));
  if(!unstable.some(Boolean)) return;

  const {notes,same}=phraseMatcher(bars,events);

  function adjust(first:number,end:number){
    // Use up to four bars of music, excluding silent trailing measures.
    let stop=Math.min(end+4,count);
    while(stop>end && !notes[stop-1].some(e=>e.attack)) stop--;
    if(stop-end<2 || anchors.slice(first+1,stop+1).some(a=>a.confidence===undefined)) return false;
    const rate=median(rates.slice(Math.max(0,first-8),first));
    if(!Number.isFinite(rate) || Math.abs(rate/typical-1)>.18) return false;
    const start=bars[end].time;
    const span=bars[stop].time-start;
    if(span<1 || span>30) return false;
    const bins=Array.from({length:Math.round(span*hz)},()=>({pitch:new Set<number>(),attack:false}));
    for(const group of notes.slice(end,stop)) for(const e of group){
      const i=Math.max(0,Math.round((e.time-start)*hz));
      if(e.attack && bins[i]) bins[i].attack=true;
      const to=Math.min(bins.length,Math.round((e.time+e.duration-start)*hz));
      for(let j=i;j<to;j++) for(const n of e.notes) bins[j].pitch.add(n%12);
    }
    const pitched=bins.filter(b=>b.pitch.size).length;
    const attacks=bins.filter(b=>b.attack).length;
    if(pitched<bins.length*.35 || attacks<3 || attacks>=bins.length) return false;
    // Contrast attack strength with the local background. Loudness alone
    // should not attract the alignment to a different section.
    function quality(at:number,speed:number){
      let sum=0,on=0,off=0;
      for(let j=0;j<bins.length;j++){
        const idx=Math.round(at*hz+j*speed)*stride;
        if(idx<0 || idx+12>=audio.length) return -Infinity;
        const bin=bins[j];
        if(bin.pitch.size){
          let dot=0;
          for(const k of bin.pitch) dot+=audio[idx+k];
          sum+=dot/Math.sqrt(bin.pitch.size);
        }
        if(bin.attack) on+=audio[idx+12]; else off+=audio[idx+12];
      }
      return sum/pitched+.38*(on/attacks-off/(bins.length-attacks));
    }
    const original=anchors[end].seconds;
    const left=anchors[first].seconds;
    const expected=(start-bars[first].time)*rate;
    const radius=Math.min(16,expected*.55);
    const min=Math.max(original-radius,left+expected*.5);
    const max=Math.min(original+radius,left+expected*1.6);
    const limit=stop===count ? duration : anchors[stop+1].seconds;
    const originalRate=(anchors[stop].seconds-original)/span;
    let best=-Infinity,position=original,speed=rate,near=quality(original,originalRate);
    for(let d=-4;d<=4;d++){
      const candidate=rate*(1+d*.01);
      for(let j=Math.ceil(min*hz);j<=Math.floor(max*hz);j++){
        const t=j/hz;
        if(t+span*candidate>=limit) break;
        const value=quality(t,candidate)-.003*Math.abs(d)-.002*Math.abs(t-original);
        if(Math.abs(t-original)<.35) near=Math.max(near,value);
        if(value>best){best=value;position=t;speed=candidate;}
      }
    }
    if(best<.56 || best<near+.045 || Math.abs(position-original)<.4) return false;
    const stretch=(position-left)/expected;
    if(Math.abs(stretch-1)<.15) return false;
    // Never squeeze a later stable section to accommodate a proposed correction.
    const trailingRest=stop<count && !notes.slice(stop).some(group=>group.some(e=>e.attack));
    if(stop<count && !trailingRest){
      const nextRate=(limit-position-span*speed)/lengths[stop];
      if(nextRate<.7*rate || nextRate>1.3*rate) return false;
    }
    // Keep every bar. Within the ambiguous section find the positive bar
    // lengths with the best joint harmony/onset fit. Penalize extreme local
    // tempi and unnecessary displacement of reliable original boundaries.
    const minRate=Math.min(1,stretch)*.78, maxRate=Math.max(1,stretch)*1.12;
    const minSpan=Math.min(...lengths.slice(first,end))*rate;
    const step=Math.max(1/hz,minSpan/64);
    const window=Math.min(4,expected*.25);
    type State={time:number;value:number;prev?:State};
    let states:State[]=[{time:left,value:0}];
    for(let i=first;i<end;i++){
      const len=lengths[i]*rate;
      const expectedEnd=left+(bars[i+1].time-bars[first].time)*rate*stretch;
      const remaining=(start-bars[i+1].time)*rate;
      const from=Math.max(expectedEnd-window,position-remaining*maxRate);
      const to=Math.min(expectedEnd+window,position-remaining*minRate);
      const times=[expectedEnd];
      if(i+1<end){
        for(let t=Math.ceil(from/step);t*step<=to;t++) times.push(t*step);
      } else times[0]=position;
      const samples=Array.from({length:24},(_,j)=>{
        const t=bars[i].time+lengths[i]*(j+.5)/24;
        const keys=new Set<number>();
        for(const e of notes[i]) if(e.time<=t && t<e.time+e.duration)
          for(const n of e.notes) keys.add(n%12);
        return {frac:(j+.5)/24,keys,weight:1/Math.sqrt(keys.size||1)};
      });
      const attacks=[...new Set(notes[i].filter(e=>e.attack).map(e=>(e.time-bars[i].time)/lengths[i]))];
      const next:State[]=[];
      for(const time of times){
        let bestValue=-Infinity,prev:State|undefined;
        for(const state of states){
          const width=time-state.time;
          const relative=width/len;
          if(relative<minRate || relative>maxRate) continue;
          let harmony=0,strength=0;
          for(const sample of samples){
            const idx=Math.round((state.time+sample.frac*width)*hz)*stride;
            for(const key of sample.keys) harmony+=audio[idx+key]*sample.weight;
          }
          for(const frac of attacks){
            const idx=Math.round((state.time+frac*width)*hz)*stride;
            strength+=audio[idx+12]??0;
          }
          const drift=Math.min(1,Math.abs(state.time-anchors[i].seconds)/len);
          const value=state.value+harmony/samples.length+.35*strength/Math.max(1,attacks.length)
            -.15*(relative-stretch)**2-.025*drift;
          if(value>bestValue){bestValue=value;prev=state;}
        }
        if(prev) next.push({time,value:bestValue,prev});
      }
      if(!next.length) return false;
      states=next;
    }
    let node=states[0];
    for(let i=end-1;i>=first;i--){
      node=node.prev!;
      const anchor=anchors[i];
      if(anchor.confidence===undefined) continue;
      anchor.seconds=node.time;
      anchor.confidence=Math.min(anchor.confidence,.4);
      anchor.uncertain=true;
    }
    for(let i=end;i<=stop;i++){
      anchors[i].seconds=position+(bars[i].time-start)*speed;
      anchors[i].confidence=Math.min(.67,best);
    }
    // A final rest may be shorter than the audible decay.
    if(trailingRest){
      for(let i=stop+1;i<=count;i++){
        if(anchors[i].confidence===undefined) break;
        const bound=i===count?duration:anchors[i+1].seconds;
        const projected=position+(bars[i].time-start)*speed;
        if(projected>=bound) break;
        anchors[i].seconds=projected;
      }
    }
    return true;
  }
  const checked=new Set<string>();
  for(let i=0;i<count-1;i++){
    if(!unstable[i]) continue;
    for(let period=1;period<=8;period++){
      let a=i;
      if(!same(a,a-period)) a+=period;
      if(!same(a,a-period)) continue;
      let end=a+1;
      while(same(a-1,a-1-period)) a--;
      while(same(end,end-period)) end++;
      const first=a-period;
      if(first<2 || end-first<Math.max(4,period*2) || end+1>=count) continue;
      const key=first+'/'+end;
      if(checked.has(key)) continue;
      checked.add(key);
      if(adjust(first,end)){i=end;break;}
    }
  }
}


export function phraseMatcher(bars:Bar[],events:EventNote[]){
  const count=bars.length-1;
  const lengths=bars.slice(1).map((b,i)=>b.time-bars[i].time);
  // Pitch classes on a normalized subdivision grid tolerate small changes
  // in note length and different written tempos between iterations.
  const signatures=lengths.map(()=>new Set<number>());
  const notes=lengths.map(()=>[] as EventNote[]);
  for(const event of events){
    let lo=0,hi=count;
    while(lo<hi){
      const mid=(lo+hi+1)>>1;
      if(bars[mid].time<=event.time+.0001) lo=mid; else hi=mid-1;
    }
    if(lo===count) continue;
    notes[lo].push(event);
    const slot=Math.round(16*(event.time-bars[lo].time)/lengths[lo]);
    for(const n of event.notes) signatures[lo].add(slot*12+n%12);
  }
  function same(a:number,b:number){
    const x=signatures[a],y=signatures[b];
    if(!x || !y || !x.size || !y.size) return false;
    let common=0;
    for(const value of x) if(y.has(value)) common++;
    return 2*common/(x.size+y.size)>=.90;
  }

  return {notes,same};
}
