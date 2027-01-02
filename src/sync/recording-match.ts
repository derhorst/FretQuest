import {align,estimateTimeline,type RequestData} from './align.ts';
import type {Anchor} from './sync.ts';

// The score contains sounding pitches, including any capo already in the file.
// Compare pitch-class profiles before attempting a second, expensive alignment.
function candidateShift(req:RequestData,audio:Float32Array){
  if(req.duration<8 || req.bars.length<5)return 0;
  const score=new Float64Array(12),recording=new Float64Array(12);
  let attacks=0;
  for(const event of req.events){
    if(!event.attack || !event.notes.length)continue;
    attacks++;
    for(const note of event.notes)score[note%12]++;
  }
  if(attacks<16 || score.filter(n=>n>0).length<4)return 0;
  for(let i=0;i<audio.length;i+=13)for(let k=0;k<12;k++)recording[k]+=audio[i+k];
  function center(profile:Float64Array){
    const mean=profile.reduce((a,b)=>a+b)/12;
    for(let i=0;i<12;i++)profile[i]-=mean;
    return Math.hypot(...profile);
  }
  const norm=center(score)*center(recording);
  if(!norm)return 0;
  const fits=Array.from(score,(_,shift)=>
    score.reduce((sum,n,k)=>sum+n*recording[(k+shift)%12],0)/norm);
  const best=Math.max(...fits),shift=fits.indexOf(best);
  if(!shift || best<.6 || best-fits[0]<.2 || fits.some((f,i)=>i!==shift && best-f<.13))return 0;
  return shift>6?shift-12:shift;
}

// A similar key alone doesn't establish that the music is the same. Require
// the candidate to improve the time-ordered match across most automatic bars.
function improves(original:Anchor[],candidate:Anchor[]){
  const previous=new Map(original.map(a=>[a.bar,a.confidence]));
  let wins=0,count=0,gain=0,total=0;
  for(const point of candidate){
    const before=previous.get(point.bar);
    if(before===undefined || point.confidence===undefined)continue;
    const delta=point.confidence-before;
    if(delta>.04)wins++;
    count++;
    gain+=delta;
    total+=point.confidence;
  }
  return count>=4 && wins>=count*.6 && gain>.08*count && total>.5*count;
}

export function matchRecording(req:RequestData,audio:Float32Array){
  const timeline=estimateTimeline(req);
  const pitched=timeline.events.filter(e=>e.attack && e.notes.length);
  const picked=!req.estimated && req.bars.length>=9 && pitched.length>=4*(req.bars.length-1)
    && pitched.filter(e=>e.notes.length===1).length>=.75*pitched.length;
  const shift=(amount:number)=>({...timeline,events:timeline.events.map(e=>({...e,
    notes:e.notes.map(n=>n+amount).filter(n=>n>=0 && n<=127)}))});
  if(req.manualTranspose!==undefined){
    const adjusted=req.manualTranspose ? shift(req.manualTranspose) : timeline;
    // The manual choice lives on the song. Do not save it as an inferred shift.
    return {timeline:adjusted,anchors:align(adjusted,audio,picked),transpose:0,picked};
  }
  const anchors=align(timeline,audio,picked);
  const transpose=candidateShift(timeline,audio);
  if(transpose && timeline.events.every(e=>e.notes.every(n=>n+transpose>=0 && n+transpose<=127))){
    const shifted=shift(transpose);
    const proposed=align(shifted,audio,picked);
    if(improves(anchors,proposed))return {timeline:shifted,anchors:proposed,transpose,picked};
  }
  return {timeline,anchors,transpose:0,picked};
}
