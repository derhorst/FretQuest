import {tr} from '../i18n/i18n.ts';
import {TimeMap, type Anchor, type Bar} from './sync.ts';

export interface Template {
  name:string;
  times:number[];
  local:boolean;
  uncertain?:number[];
}

export function scoreTemplate(bars:Bar[]):Template {
  return {name:tr('Guitar Pro · Bars and tempo'),times:bars.map(b=>b.time),local:false};
}

// A single first-beat pin translates the entire source timeline. Keep any
// later user pins for the two-point calibration instead of overriding them.
export function offsetDraft(template:Template,duration:number,ms:number):Anchor[]|undefined{
  if(!template.local||!Number.isFinite(ms))return;
  const seconds=template.times[0]+ms/1000;
  if(seconds<0||template.times.at(-1)!+ms/1000>duration)return;
  return ms===0?[]:[{bar:0,seconds}];
}

/** Old versions saved just the anchors under a score hash and a recording hash. */
export function localTemplates(storage:Pick<Storage,'length'|'key'|'getItem'>,scoreId:string,bars:Bar[]):Template[] {
  const result:Template[]=[];
  const prefix='guitar-detect.sync.v1.'+scoreId+'.';
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(!key?.startsWith(prefix)) continue;
    const hash=key.slice(prefix.length);
    if(!/^[a-f0-9]{64}$/.test(hash)) continue;
    try {
      const map=new TimeMap(bars,Number.MAX_VALUE);
      map.restore(JSON.parse(storage.getItem(key) ?? '[]'));
      if(!map.anchors.length) continue;
      const label=storage.getItem(key+'.label') || tr('Local recording');
      result.push({
        name:label+' · '+map.anchors.length+tr(' Markers · ')+hash.slice(0,7),
        uncertain:map.anchors.filter(a=>a.uncertain).map(a=>a.bar),
        times:bars.map(b=>map.media(b.time)),local:true
      });
    } catch { /* One unreadable recording must not hide the rest. */ }
  }
  return result;
}

/** Fit the template's musical timeline to the video. Only confirmed video positions
 * are hard constraints. A local recording keeps its original timing until calibrated. */
export function project(template:Template, map:TimeMap, fixed:Anchor[]) {
  const {times,local}=template;
  if(times.length!==map.bars.length || times.length<2 ||
    times.some((t,i)=>!Number.isFinite(t) || (i>0 && t<=times[i-1])))
    throw Error(tr('The reference has no valid bar sequence.'));
  const fit=new TimeMap(times.map((time,i)=>({time,label:map.bars[i].label})),map.duration);
  fit.restore(fixed);
  const uncertain=new Set(template.uncertain);
  const pins=new Map(fixed.map(a=>[a.bar,a]));
  const anchors:Anchor[]=[];
  const positions=times.map((time,bar)=>{
    const pin=pins.get(bar);
    const seconds=pin?.seconds ?? (fixed.length ? fit.media(time) :
      local ? time : (time-times[0])/(times[times.length-1]-times[0])*map.duration);
    if(seconds>=0 && seconds<=map.duration)
      anchors.push(pin ?? (uncertain.has(bar) ? {bar,seconds,confidence:.4,uncertain:true} : {bar,seconds,confidence:.5}));
    return seconds;
  });
  return {anchors,positions};
}
