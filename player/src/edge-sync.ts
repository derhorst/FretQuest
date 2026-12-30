import type {RequestData} from './align.ts';
import type {Anchor} from './sync.ts';

/** DTW consumes the entire score, including pickups or endings missing on the
 * recording. Test a continuation of the adjacent tempo on the audible overlap. */
export function refineEdges(req:RequestData,anchors:Anchor[],audio:Float32Array,flux:Float32Array){
  const {bars,events,duration}=req;
  const n=bars.length-1;
  if(n<10 || anchors.length!==bars.length || anchors.some((a,i)=>a.bar!==i)) return;
  const times=anchors.map(a=>a.seconds);
  const rates=times.slice(1).map((t,i)=>(t-times[i])/(bars[i+1].time-bars[i].time));
  const limit=Math.min(16,Math.floor(n/3));
  const drop=new Set<number>();
  for(const intro of [true,false]){
    const ordered=intro?rates:[...rates].reverse();
    const sample=ordered.slice(0,Math.min(n,limit+8)).sort((a,b)=>a-b);
    const median=sample[Math.floor(sample.length/2)];
    let count=0;
    while(count<limit && ordered[count]<median*.86) count++;
    if(count<2 || ordered[count]<median*.86) continue;
    // The boundary next to a compressed run can itself be pulled inward.
    if(count<limit && ordered[count]<median*.96) count++;
    const pivot=intro?count:n-count;
    const affected=anchors.filter(a=>intro?a.bar<=pivot:a.bar>=pivot);
    if(affected.some(a=>a.confidence===undefined || a.uncertain)) continue;
    const nearby=ordered.slice(count,count+5).sort((a,b)=>a-b);
    const rate=nearby[Math.floor(nearby.length/2)];
    if(nearby[1]<rate*.9 || nearby[3]>rate*1.1) continue;
    const base=times[pivot], origin=bars[pivot].time;
    const projected=(time:number,r:number)=>base+(time-origin)*r;
    if(intro?projected(bars[0].time,rate)>-.15:projected(bars[n].time,rate)<duration+.15) continue;
    const attacks=events.filter(e=>e.attack && e.notes.length && (intro?e.time<origin:e.time>=origin));
    const cues=attacks.map(e=>{
      let lo=0,hi=n;
      while(lo+1<hi){
        const mid=(lo+hi)>>1;
        if(bars[mid].time<=e.time) lo=mid;
        else hi=mid;
      }
      const i=e.time>=bars[0].time && e.time<bars[n].time ? lo : -1;
      if(i<0) return;
      return {time:e.time,old:times[i]+(e.time-bars[i].time)*rates[i],pcs:[...new Set(e.notes.map(note=>note%12))]};
    }).filter(c=>c!==undefined);
    function evidence(t:number,pcs:number[]){
      let pitch=0;
      for(const dt of [.06,.12,.18]){
        const index=Math.round((t+dt)*20)*13;
        for(const pc of pcs) pitch+=audio[index+pc]??0;
      }
      let peak=0;
      const frame=Math.round(t*200);
      for(let j=-5;j<=5;j++) peak=Math.max(peak,flux[frame+j]??0);
      return pitch/(3*Math.sqrt(pcs.length))+.22*Math.min(1,peak);
    }
    const restOnly=intro && cues.every(c=>projected(c.time,rate)>=0);
    let gain=restOnly ? .018 : .045,best=0;
    for(let step=-12;step<=12;step++){
      const r=rate*(1+step*.0025);
      let delta=0,used=0;
      for(const c of cues){
        const t=projected(c.time,r);
        if(t<0 || t+.18>duration) continue;
        delta+=evidence(t,c.pcs)-evidence(c.old,c.pcs);
        used++;
      }
      const improvement=delta/used-Math.abs(step)*.001;
      if(used>=6 && improvement>gain){gain=improvement;best=r;}
    }
    if(!best) continue;
    for(const a of affected){
      if(a.bar===pivot) continue;
      const t=projected(bars[a.bar].time,best);
      // TimeMap extrapolates beyond its outer anchors. Never clamp several
      // bars to the same position or create a marker outside the waveform.
      if(t<0 || t>duration) drop.add(a.bar);
      else {a.seconds=t;a.confidence=Math.min(.65,a.confidence!);}
    }
  }
  for(let i=anchors.length-1;i>=0;i--) if(drop.has(i)) anchors.splice(i,1);
}
