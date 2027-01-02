import type {EventNote,RequestData} from './align.ts';
import type {Anchor,TimeMap} from './sync.ts';
import {validExtraBars} from './anchors.ts';

// Keep the last written instance immediately before the first change. The
// extra passes belong to the opening bar, before the following section.
function repeatOpening(anchors:Anchor[],written:number,extra:number,start:number){
  const span=(anchors[written].seconds-start)/(written+extra);
  for(let i=1;i<written;i++)anchors[i].seconds=start+(extra+i)*span;
  const first=anchors[0];
  first.seconds=start;
  first.extraBars=extra;
  first.repeatBar=true;
  first.confidence=Math.min(.6,first.confidence!);
}

// Previous analyses placed the matched repeats as a wait after the last
// identical bar. Recognize only that exact equidistant grid, never a pin.
export function restoreOpening(map:TimeMap,events:EventNote[]){
  const {anchors,bars}=map;
  const last=anchors.slice(0,8).findIndex(a=>a.extraBars);
  if(last<1 || !anchors[last+1] || anchors[last].repeatBar!==undefined || anchors[last].confidence!>.6 ||
    anchors.slice(0,last+2).some((a,i)=>a.bar!==i || a.uncertain || a.confidence===undefined))return;
  const extra=anchors[last].extraBars!,start=anchors[0].seconds;
  const span=(anchors[last+1].seconds-start)/(last+1+extra);
  const figure=(i:number)=>events.filter(e=>e.attack && e.notes.length &&
    e.time>=bars[i].time-.0001 && e.time<bars[i+1].time-.0001)
    .map(e=>Math.round((e.time-bars[i].time)*1000)+':'+e.notes.join(','));
  const first=figure(0);
  if(first.length<4 || first.length>32)return;
  for(let i=1;i<=last;i++){
    if(Math.abs(anchors[i].seconds-start-i*span)>.00001 || figure(i).join('|')!==first.join('|'))return;
  }
  delete anchors[last].extraBars;
  repeatOpening(anchors,last+1,extra,start);
}

type Cue={fraction:number;pcs:number[]};
export function pickingCues(req:Pick<RequestData,'bars'|'events'>,transpose=0){
  const cues=req.bars.slice(1).map(()=>[] as Cue[]);
  let bar=0;
  for(const e of req.events.filter(e=>e.attack && e.notes.length).sort((a,b)=>a.time-b.time)){
    while(bar<cues.length && e.time>=req.bars[bar+1].time-.0001)bar++;
    if(bar>=cues.length)break;
    const start=req.bars[bar].time;
    cues[bar].push({fraction:(e.time-start)/(req.bars[bar+1].time-start),
      pcs:[...new Set(e.notes.map(note=>((note+transpose)%12+12)%12))]});
  }
  return cues;
}

// A long interval is not enough. Each additional pass must have attacks
// at the expected beats and the right pitches in the right order. Compare
// with the bar-average spectrum to reject a sustained or strummed chord.
function matchesPass(cues:Cue[],start:number,span:number,audio:Float32Array,flux:Float32Array){
  const mean=new Float64Array(12);
  const radius=Math.min(12,Math.round(80*span/cues.length));
  let fit=0,hits=0,attacks=0;
  for(const {fraction,pcs} of cues){
    const t=start+fraction*span;
    const offset=Math.round(t*20)*13;
    let pitch=0;
    for(let k=1;k<=3;k++){
      const frame=offset+k*13;
      for(let pc=0;pc<12;pc++)mean[pc]+=(audio[frame+pc]??0)/3;
      for(const pc of pcs)pitch+=(audio[frame+pc]??0)/3;
    }
    pitch/=Math.sqrt(pcs.length);
    fit+=pitch;
    if(pitch>=.32)hits++;
    const center=Math.round(t*200);
    for(let j=center-radius;j<=center+radius;j++){
      if(flux[j]>=.18){attacks++;break;}
    }
  }
  const n=cues.length;
  if(hits<n*.6 || attacks<n*.5 || fit<n*.48)return false;
  let baseline=0;
  for(const {pcs} of cues)for(const pc of pcs)baseline+=mean[pc]/(n*Math.sqrt(pcs.length));
  return fit-baseline>=n*.07;
}

export function uncheckedGap(a:Anchor,b?:Anchor){
  return !!a.extraBars && a.repeatBar===undefined && !a.uncertain && a.confidence!==undefined &&
    b?.bar===a.bar+1 && !b.uncertain && b.confidence!==undefined;
}

// Also usable on saved grids. Never move a marker or replace a manual pin.
export function checkPickedGaps(cues:Cue[][],anchors:Anchor[],audio:Float32Array,flux:Float32Array){
  for(const [index,a] of anchors.entries()){
    const next=anchors[index+1];
    if(!uncheckedGap(a,next))continue;
    const figure=cues[a.bar];
    const count=a.extraBars!+1;
    const span=(next.seconds-a.seconds)/count;
    a.repeatBar=false;
    if(!figure || figure.length<4 || figure.length>32 || new Set(figure.flatMap(c=>c.pcs)).size<3)continue;
    let pass=1;
    while(pass<count && matchesPass(figure,a.seconds+pass*span,span,audio,flux))pass++;
    if(pass===count)a.repeatBar=true;
  }
}

// The frame-level path can wander between sustained strings. Score each
// candidate pair of bar lines against all the attacks it would place in the
// player, using the same linear interpolation as the playback clock.
export function refinePicking(req:RequestData,anchors:Anchor[],audio:Float32Array,flux:Float32Array){
  const n=anchors.length-1;
  if(n<8 || anchors.length!==req.bars.length || anchors.some((a,i)=>a.bar!==i || a.uncertain))return;
  const lengths=req.bars.slice(1).map((b,i)=>b.time-req.bars[i].time);
  const spans=lengths.map((_,i)=>anchors[i+1].seconds-anchors[i].seconds);
  const rates=spans.map((span,i)=>span/lengths[i]).sort((a,b)=>a-b);
  const typical=rates[Math.floor(n/2)];
  if(!(typical>0) || !Number.isFinite(typical) || rates.filter(r=>Math.abs(r/typical-1)<.1).length<n*.6)return;
  if(anchors.filter(a=>(a.confidence??1)>.55).length<n*.6)return;

  const cues=pickingCues(req);
  function evidence(i:number,start:number,span:number){
    let sum=0;
    for(const cue of cues[i]){
      const t=start+span*cue.fraction;
      const frame=Math.round(t*20)*13;
      let pitch=0;
      for(const pc of cue.pcs)for(let k=1;k<=3;k++)pitch+=audio[frame+k*13+pc]??0;
      const index=Math.round(t*200);
      let attack=0;
      for(let j=-8;j<=8;j++)attack=Math.max(attack,(flux[index+j]??0)*(1-Math.abs(j)*.075));
      sum+=(cue.fraction===0 ? 1.25 : 1)*(pitch/(3*Math.sqrt(cue.pcs.length))+.38*Math.min(attack,1)+.14*(audio[frame+12]??0));
    }
    return sum/Math.max(4,cues[i].length);
  }

  const expected=lengths.map(t=>t*typical);
  const stretch=spans.map((s,i)=>Math.max(0,s-expected[i]));
  const choices=anchors.map((a,i)=>{
    const times=[a.seconds];
    if(i===n || a.confidence===undefined || !cues[i].length)return times;
    const excess=stretch.slice(Math.max(0,i-2),i+2).reduce((a,b)=>a+b,0);
    const radius=excess>expected[i]*.35 ? Math.min(2.5,expected[i]+.1) : Math.min(.18,expected[i]*.06);
    const step=radius>.5 ? .05 : .025;
    for(let d=step;d<=radius;d+=step){
      if(a.seconds>=d)times.push(a.seconds-d);
      if(a.seconds+d<req.duration)times.push(a.seconds+d);
    }
    return times;
  });
  // Accept extra recording time only in near-whole bars at a steady pace.
  // Never infer a gap next to a pin, or force one into a continuous passage.
  function extraBars(i:number,start:number,span:number){
    const ratio=span/expected[i],whole=Math.round(ratio);
    if(!validExtraBars(whole-1) || Math.abs(whole-ratio)>.18 || cues[i].length<4 ||
      anchors[i].confidence===undefined || anchors[i+1].confidence===undefined)return 0;
    // A real slowdown can also take twice as long. Prefer continuous playing
    // unless the pitches and attacks favour a normal bar followed by a hold.
    const normal=evidence(i,start,span/whole);
    if(normal<.45 || normal<evidence(i,start,span)+.045)return 0;
    return whole-1;
  }
  // Bound the work on long or unusually dense scores before the nested search.
  if(cues.reduce((sum,c,i)=>sum+c.length*choices[i].length*choices[i+1].length,0)>5_000_000)return;
  const links:number[][]=[];
  let scores=choices[0].map(t=>-.25*Math.abs(t-anchors[0].seconds));
  for(let i=0;i<n;i++){
    links.push([]);
    scores=choices[i+1].map(end=>{
      let best=-Infinity,previous=0;
      for(let j=0;j<choices[i].length;j++){
        const start=choices[i][j],span=end-start;
        if(span<=0)continue;
        const gap=extraBars(i,start,span);
        const played=span/(1+gap);
        const deviation=Math.abs(played/expected[i]-1);
        if(!gap && deviation>.24 && (j || end!==anchors[i+1].seconds))continue;
        const value=scores[j]+evidence(i,start,played)-Math.min(.32,7*deviation**2)-(gap ? .25 : 0);
        if(value>best){best=value;previous=j;}
      }
      links[i].push(previous);
      return best-.10*Math.abs(end-anchors[i+1].seconds);
    });
  }
  let index=0;
  for(let i=n-1;i>=0;i--){
    index=links[i][index];
    const a=anchors[i];
    if(a.confidence===undefined)continue;
    a.seconds=choices[i][index];
    const span=anchors[i+1].seconds-a.seconds;
    const extra=extraBars(i,a.seconds,span);
    if(extra)a.extraBars=extra;
    if(Math.abs(span/expected[i]-1)>.2)a.confidence=Math.min(.6,a.confidence);
  }

  checkPickedGaps(cues,anchors,audio,flux);

  // Free-start DTW aligns the *last* occurrence of a repeated opening figure.
  // Walk back over complete matching bars, not silence or a different intro.
  // Leave the first distinct chord and the rest of the path exactly in place.
  const first=cues[0];
  if(first.length<4 || first.length>32 || first[0].fraction>.01 ||
    new Set(first.flatMap(c=>c.pcs)).size<3 || anchors[0].seconds<expected[0]*.85)return;
  const sameFigure=(i:number)=>cues[i].length===first.length && first.every((c,j)=>
    Math.abs(c.fraction-cues[i][j].fraction)<.01 && c.pcs.join()===cues[i][j].pcs.join());
  let written=1;
  while(written<n && sameFigure(written) && Math.abs(lengths[written]/lengths[0]-1)<.02)written++;
  if(written>8 || anchors.slice(0,written+1).some(a=>a.confidence===undefined || a.extraBars))return;
  const boundary=anchors[written].seconds;
  const pace=(boundary-anchors[0].seconds)/written;
  if(Math.abs(pace/expected[0]-1)>.12)return;
  const original=evidence(0,anchors[0].seconds,pace);
  for(let extra=4;extra>=1;extra--){
    const count=written+extra;
    const predicted=boundary-count*pace;
    let best=0,start=-1;
    for(let j=Math.max(0,Math.floor((predicted-pace*.22)*200));j<=(predicted+pace*.22)*200;j++){
      const t=j/200,span=(boundary-t)/count;
      if(flux[j]<.28 || audio[Math.round(t*20)*13+12]<.3)continue;
      const quality=evidence(0,t,span);
      if(quality<Math.max(.62,original-.08))continue;
      let total=quality;
      for(let b=1;b<count;b++){
        const fit=evidence(0,t+b*span,span);
        if(fit<.52){total=0;break;}
        total+=fit;
      }
      if(!total || total/count<.64)continue;
      const value=total/count+.12*Math.min(1,flux[j]);
      if(value>best){best=value;start=t;}
    }
    if(start<0)continue;
    repeatOpening(anchors,written,extra,start);
    break;
  }
}
