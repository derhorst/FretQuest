import type {RequestData} from './align.ts';
import type {Anchor} from './sync.ts';

type Cue={fraction:number;attack:boolean;pitches:number[]};
type State={seconds:number;score:number;previous?:State};

// Compare complete bar intervals, since moving a boundary changes the playback
// time of every chord in both adjacent bars. Input chroma is sampled at 20 Hz.
export function refineChords(req:RequestData,anchors:Anchor[],audio:Float32Array,flux:Float32Array){
  const {bars,duration}=req;
  if(bars.length<3 || anchors.length!==bars.length || anchors.some((a,i)=>a.bar!==i)) return;
  const cues:Cue[][]=bars.map(()=>[]);
  const events=[...req.events].sort((a,b)=>a.time-b.time);
  let index=0;
  let active:typeof events=[];
  for(let i=0;i<bars.length-1;i++){
    const start=bars[i].time,length=bars[i+1].time-start;
    // Merge simultaneous notes across tracks. Sample the ringing chord between
    // attacks too, so tied notes and broken chords contribute to the match.
    const times=new Map<number,boolean>();
    for(let s=0;s<32;s++) times.set(start+length*(s+.5)/32,false);
    const first=index;
    while(index<events.length && events[index].time<start+length-.0001){
      const e=events[index++];
      if(e.attack && e.time>=start-.0001) times.set(Math.max(start,e.time),true);
    }
    let j=first;
    for(const [time,attack] of [...times].sort(([a],[b])=>a-b)){
      while(j<index && events[j].time<=time+.001) active.push(events[j++]);
      active=active.filter(e=>e.time+e.duration>time+.001);
      const pitches=[...new Set(active.flatMap(e=>e.notes.map(n=>n%12)))];
      cues[i].push({fraction:(time-start)/length,attack,pitches});
    }
    while(j<index) active.push(events[j++]);
  }
  if(!cues.some(group=>group.some(c=>c.pitches.length>=3))) return;

  // Estimate the local tempo from the unmodified timeline, allowing gradual drift.
  const rates=anchors.slice(1).map((a,i)=>(a.seconds-anchors[i].seconds)/(bars[i+1].time-bars[i].time));
  const typical=rates.map((_,i)=>{
    const nearby=rates.slice(Math.max(0,i-3),i+4).sort((a,b)=>a-b);
    return nearby[Math.floor(nearby.length/2)];
  });
  function interval(i:number,start:number,end:number){
    const len=end-start,original=anchors[i+1].seconds-anchors[i].seconds;
    const stretch=len/original-1;
    if(len<=0 || Math.abs(stretch)>.14) return -Infinity;
    let harmony=0,weight=0,rhythm=0,count=0;
    for(const cue of cues[i]){
      const time=start+len*cue.fraction;
      if(cue.attack){
        const center=Math.round(time*200);
        let peak=0;
        for(let d=-6;d<=6;d++) peak=Math.max(peak,(flux[center+d]??0)-.055*Math.abs(d));
        rhythm+=Math.min(1,peak);count++;
      }
      if(!cue.pitches.length) continue;
      const frame=Math.round((time+(cue.attack ? .08 : 0))*20);
      let energy=0;
      for(const pitch of cue.pitches){
        const k=frame*13+pitch;
        energy+=((audio[k-13]??0)+6*(audio[k]??0)+(audio[k+13]??0))*.125;
      }
      const w=cue.pitches.length>=3?1:.7;
      harmony+=w*energy/Math.sqrt(cue.pitches.length);
      weight+=w;
    }
    const drift=len/(bars[i+1].time-bars[i].time)/typical[i]-1;
    return 2.5*harmony/Math.max(1,weight)+.26*rhythm/Math.max(1,count)
      -2*stretch*stretch-4*Math.min(.04,drift*drift);
  }

  // The original path is always an option. Limit proposals to nearby attacks
  // and a small grid so the search cannot jump into another beat or phrase.
  let states:State[]=[{seconds:anchors[0].seconds,score:0}];
  for(let i=1;i<anchors.length;i++){
    const a=anchors[i];
    const locked=(!cues[i].some(c=>c.pitches.length>=2) && !cues[i-1].some(c=>c.pitches.length>=2)) ||
      a.confidence===undefined || i===anchors.length-1 ||
      a.uncertain || anchors[i-1].uncertain || anchors[i+1]?.uncertain;
    const choices=new Set([a.seconds]);
    const center=Math.round(a.seconds*20);
    const audible=audio.subarray(Math.max(0,center-4)*13,(center+5)*13).some(v=>v>0);
    if(!locked && audible){
      for(let d=-8;d<=8;d++){
        const t=Math.round(a.seconds*200)+d*4;
        let peak=t;
        for(let p=t-2;p<=t+2;p++) if(flux[p]>flux[peak]) peak=p;
        const seconds=(flux[peak]>.38?peak:t)/200;
        if(seconds>0 && seconds<duration) choices.add(seconds);
      }
    }
    const next:State[]=[];
    for(const seconds of choices){
      const shift=seconds-a.seconds;
      const penalty=.09*Math.abs(shift)+.85*shift**2;
      let best=-Infinity,previous:State|undefined;
      for(const state of states){
        const value=state.score+interval(i-1,state.seconds,seconds)-penalty;
        if(value>best){best=value;previous=state;}
      }
      if(previous) next.push({seconds,score:best,previous});
    }
    if(!next.length) return;
    states=next;
  }
  let changed=0;
  let node:State|undefined=states[0];
  for(let i=anchors.length-1;i>=0 && node;i--){
    const delta=Math.abs(anchors[i].seconds-node.seconds);
    if(delta>=.005) changed++;
    if(delta>.1 && anchors[i].confidence!==undefined)
      anchors[i].confidence=Math.min(.67,anchors[i].confidence!);
    anchors[i].seconds=node.seconds;
    node=node.previous;
  }
  return changed;
}

// A sparse sheet can lock onto a subdivision instead of the downbeat.
// Require a steady surrounding pulse and a real attack near the prediction.
export function refineSheetPulse(req:RequestData,anchors:Anchor[],flux:Float32Array){
  if(!req.estimated || anchors.length!==req.bars.length) return 0;
  const starts=new Set(req.events.filter(e=>e.attack && e.notes.length>=2).map(e=>Math.round(e.time*1000)));
  const times=anchors.map(a=>a.seconds);
  let changed=0;
  for(let i=3;i<times.length-3;i++){
    if(anchors[i].confidence===undefined || anchors.slice(i-1,i+2).some(a=>a.uncertain) ||
       !starts.has(Math.round(req.bars[i].time*1000))) continue;
    const period=(times[i+1]-times[i-1])/2;
    const expected=times[i-1]+period;
    const error=Math.abs(expected-times[i]);
    if(error<.09 || error>Math.min(.4,period*.16)) continue;
    const nearby=[i-3,i-2,i+1,i+2].map(j=>times[j+1]-times[j]);
    if(nearby.filter(t=>Math.abs(t-period)<.05*period).length<3) continue;
    const center=Math.round(expected*200);
    let best=.48,peak=center;
    for(let j=center-10;j<=center+10;j++){
      const value=flux[j]-.025*Math.abs(j-center);
      if(value>best){best=value;peak=j;}
    }
    if(best>.48 && peak/200>times[i-1] && peak/200<times[i+1]){
      anchors[i].seconds=peak/200;
      changed++;
    }
  }
  return changed;
}

// A lyric sheet gives the order of chords but does not measure their durations.
// Compare the notes unique to each harmony across the two adjacent spans.
export function refineFreeChanges(req:RequestData,anchors:Anchor[],audio:Float32Array,flux:Float32Array,meter?:import('./meter.ts').Meter){
  if(!req.estimated || anchors.length!==req.bars.length)return 0;
  const symbols=new Map(req.events.filter(e=>e.untimed&&e.attack)
    .map(e=>[Math.round(e.time*1000),new Set(e.notes.map(n=>n%12))]));
  const chords=req.bars.map(b=>symbols.get(Math.round(b.time*1000)));
  const times=anchors.map(a=>a.seconds);
  const anticipations=new Map<string,{index:number;time:number;strong:boolean}[]>();
  const peak=(seconds:number,beat:number)=>{
    const center=Math.round(seconds*200),radius=Math.round(Math.min(.05,beat*.08)*200);
    let value=0;
    for(let k=center-radius;k<=center+radius;k++)value=Math.max(value,flux[k]??0);
    return value;
  };
  const signature=(pcs:Set<number>)=>[...pcs].sort((a,b)=>a-b).join(',');
  let changed=0;
  for(let i=1;i<anchors.length-1;i++){
    const a=chords[i-1],b=chords[i];
    if(!a||!b||anchors[i].confidence===undefined||anchors.slice(i-1,i+2).some(p=>p.uncertain))continue;
    const left=[...a].filter(n=>!b.has(n)),right=[...b].filter(n=>!a.has(n));
    if(!left.length||!right.length)continue;
    const start=times[i-1],mid=times[i],end=times[i+1];
    const radius=.56*Math.min(mid-start,end-mid);
    if(radius<.3)continue;
    const energy=(f:number,pcs:number[])=>pcs.reduce((sum,n)=>sum+(audio[f*13+n]??0),0)/pcs.length;
    const origin=Math.ceil(start*20);
    const sums=[0];
    for(let f=origin;f<end*20;f++){
      sums.push(sums.at(-1)!+energy(f,left)-energy(f,right));
    }
    const integral=(t:number)=>sums[Math.max(0,Math.min(sums.length-1,Math.round(t*20)-origin))]/20;
    const window=Math.min(.55,radius*.7);
    let best=mid,score=.035;
    for(let k=Math.ceil((mid-radius)*200);k<=(mid+radius)*200;k++){
      const t=k/200,shift=Math.abs(t-mid);
      if(shift<.18||!(flux[k]>.35))continue;
      const before=(integral(t)-integral(t-window))/window;
      const after=(integral(t+window)-integral(t))/window;
      if(before<.03||after>-.03)continue;
      const gain=integral(t)-integral(mid);
      if(gain<.05*shift)continue;
      const value=gain-.025*shift+.08*(before-after)+.025*Math.min(1,flux[k]);
      if(value>score){score=value;best=t;}
    }
    if(best!==mid && best>anchors[i-1].seconds && best<end){
      anchors[i].seconds=best;
      changed++;
      // A strum can anticipate a metrical change by an eighth. Require a
      // steady grid, a second attack and sustained incoming harmony.
      const pulses=meter==='3/4'?3:meter==='6/8'?2:4;
      const beat=(end-start)/(2*pulses);
      const position=(best-start)/beat;
      const next=Math.round(position+.5);
      if(next<2 || next>=2*pulses || Math.abs(position+.5-next)>.09 ||
        Math.abs(mid-start-pulses*beat)>.2*beat)continue;
      const time=start+next*beat;
      if(peak(time-beat,beat)<.45 || peak(time-2*beat,beat)<.45)continue;
      const attack=peak(time,beat);
      if(attack<.22 || integral(time+.5*beat)-integral(time)>-.04*beat)continue;
      const key=signature(a)+'>'+signature(b)+'@'+next;
      const group=anticipations.get(key)??[];
      group.push({index:i,time,strong:attack>=Math.max(.5,.4*peak(best,beat))});
      anticipations.set(key,group);
    }
  }
  // An isolated syncopation stays on the offbeat. Repeated passages can
  // support a weaker accent if another occurrence has a clear pulse.
  for(const group of anticipations.values()){
    if(group.length<2 || !group.some(p=>p.strong))continue;
    for(const {index,time} of group){
      if(time<anchors[index+1].seconds)anchors[index].seconds=time;
    }
  }
  return changed;
}
