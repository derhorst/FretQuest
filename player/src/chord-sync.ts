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
