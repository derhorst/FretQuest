import {tr} from '../i18n/i18n.ts';
import {TimeMap} from './sync.ts';
import {phraseMatcher} from '../course/phrases.ts';
import type {EventNote} from './align.ts';

/** Insert another pass of [from,to) at to. Both boundaries are original media seconds. */
export interface Replay {from:number;to:number}
export interface Section {first:number;end:number;missing:number;period?:number}
export interface PracticeVersion {map:TimeMap;replays:Replay[];sections:Section[]}

const median=(values:number[])=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];

/** Estimate missing complete cycles from the nearby performed tempo. Never
 * interpret a single rushed bar as a change of arrangement. */
export function detectSections(map:TimeMap,events:EventNote[]):Section[]{
  const uncertain=new Set(map.anchors.filter(a=>a.uncertain).map(a=>a.bar));
  if(!uncertain.size) return [];
  const {bars}=map;
  const {same}=phraseMatcher(bars,events);
  const regions:Section[]=[];
  for(let first=0;first<bars.length-1;first++){
    if(!uncertain.has(first)) continue;
    let end=first+1;
    while(end<bars.length-1 && uncertain.has(end)) end++;
    const rates:number[]=[];
    for(let i=Math.max(0,first-8);i<first;i++){
      if(!uncertain.has(i)) rates.push((map.media(bars[i+1].time)-map.media(bars[i].time))/(bars[i+1].time-bars[i].time));
    }
    const rate=median(rates);
    const duration=map.media(bars[end].time)-map.media(bars[first].time);
    const size=end-first;
    for(let period=1;period<=Math.min(8,size/2);period++){
      let valid=true;
      for(let i=first+period;i<end;i++)
        if(!same(i,i-period)){valid=false;break;}
      if(!valid) continue;
      let error=Infinity,missing=0;
      for(let k=period;k<=size-period;k+=period){
        const distance=Math.abs((bars[end-k].time-bars[first].time)*rate-duration);
        if(distance<error){missing=k;error=distance;}
      }
      const beat=rate*(bars[end].time-bars[first].time)/size;
      if(error<beat*.35 && missing) regions.push({first,end,missing,period});
      break;
    }
    first=end-1;
  }
  return regions;
}

export function suggestRepeats(map:TimeMap,events:EventNote[]){
  const sections=detectSections(map,events);
  if(sections.length){
    try {return makePracticeVersion(map,sections);} catch { /* Allow manual setup. */ }
  }
}

/** Build a separate, strictly increasing timeline. The source map and local
 * templates are never written back with virtual playback positions. */
export function makePracticeVersion(original:TimeMap,sections:Section[]):PracticeVersion {
  const {bars}=original;
  const times=bars.map(b=>original.media(b.time));
  const result=[...times];
  const replays:Replay[]=[];
  let added=0,previousEnd=0;
  for(const {first,end,missing,period=1} of sections){
    const available=end-first-missing;
    if(![first,end,missing].every(Number.isInteger) || first<previousEnd || end>=bars.length ||
       available<1 || missing<1 || times[first]<0 || times[end]>original.duration)
      throw Error(tr('Please select a valid section with at least one existing bar.'));
    if(original.anchors.some(a=>a.bar>first && a.bar<end && a.confidence===undefined))
      throw Error(tr('The section contains fixed marks. Please adjust the boundaries.'));
    // Use the longest complete block that can be copied an integral number of times.
    let block=Math.min(available,missing);
    while(block>0 && (missing%block || block%period)) block--;
    if(!block) throw Error(tr('No complete repetition was found.'));
    const from=times[first];
    const scale=(times[end]-from)/(bars[first+available].time-bars[first].time);
    const sourceTimes=Array.from({length:available+1},(_,i)=>{
      const expected=from+(bars[first+i].time-bars[first].time)*scale;
      if(i===0 || i===available) return i===0 ? from : times[end];
      // A compressed map can still contain the actual attacks close to this beat.
      let nearest=expected, distance=Math.min(.09,(times[end]-from)/available*.1);
      for(let j=first+1;j<end;j++){
        const d=Math.abs(times[j]-expected);
        if(d<distance){distance=d;nearest=times[j];}
      }
      return nearest;
    });
    const to=sourceTimes[block];
    const span=to-from;
    if(!(span>.25) || !Number.isFinite(span)) throw Error(tr('The repetition section is too short.'));
    const copies=missing/block;
    for(let k=0;k<copies;k++) replays.push({from,to});
    for(let i=0;i<end-first;i++){
      const pass=Math.min(copies,Math.floor(i/block));
      result[first+i]=sourceTimes[i-pass*block]+added+pass*span;
    }
    added+=copies*span;
    for(let i=end;i<bars.length;i++) result[i]=times[i]+added;
    previousEnd=end;
  }
  const map=new TimeMap(bars,original.duration+added);
  const source=new Map(original.anchors.map(a=>[a.bar,a]));
  map.restore(result.map((seconds,bar)=>{
    const a=source.get(bar);
    if(sections.some(s=>bar>=s.first && bar<s.end))
      return {bar,seconds,confidence:.6};
    return a ? {...a,seconds} : {bar,seconds,confidence:.5};
  }));
  return {map,replays,sections};
}

/** Offset for a seek on the expanded exercise timeline. */
export function offsetAt(seconds:number,replays:Replay[]){
  let offset=0;
  for(const r of replays){
    if(seconds<r.to+offset) break;
    offset+=r.to-r.from;
  }
  return offset;
}

export function extendedSamples(samples:Float32Array,duration:number,replays:Replay[]){
  const length=duration+replays.reduce((sum,r)=>sum+r.to-r.from,0);
  const out=new Float32Array(Math.round(samples.length*length/duration));
  for(let i=0;i<out.length;i++){
    const t=i*length/out.length;
    out[i]=samples[Math.floor((t-offsetAt(t,replays))*samples.length/duration)]??0;
  }
  return out;
}

/** Persist the choice, never the extended audio or its shifted anchors. */
export function repeatChoice(plan:PracticeVersion){
  return JSON.stringify({sections:plan.sections,replays:plan.replays});
}

export function restoreChoice(value:string|null,map:TimeMap,suggestion?:PracticeVersion){
  if (!value || value==='original') return;
  try {
    const {sections,replays}=JSON.parse(value);
    if (!Array.isArray(sections) || !sections.length || !Array.isArray(replays)) return;
    if (sections.some(s=>s.period!==undefined)) {
      // Detected sections must still be confirmed by the current analysis.
      return suggestion && JSON.stringify(suggestion.sections)===JSON.stringify(sections) ? suggestion : undefined;
    }
    if (sections.length!==1 || !Number.isSafeInteger(sections[0].missing) ||
        sections[0].missing<1 || sections[0].missing>=map.bars.length) return;
    const plan=makePracticeVersion(map,sections);
    // A changed manual cut must be reviewed before using it again.
    if (replays.length===plan.replays.length && plan.replays.every(({from,to},i)=>
      Math.abs(from-replays[i].from)<.01 && Math.abs(to-replays[i].to)<.01)) return plan;
  } catch { /* Invalid preferences must not block opening the original. */ }
}
