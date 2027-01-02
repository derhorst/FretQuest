import {cleanAnchors,time,bar} from '../sync/anchors.ts';
import {isHash} from '../sync/community-wire.ts';
export {isHash} from '../sync/community-wire.ts';
import {tr} from '../i18n/i18n.ts';
import {records} from '../progress/shared.ts';
import {read,save} from '../progress/storage.ts';
import {validLayout,type Boundary} from '../playback/song-parts.ts';
import type {Song} from '../library/song-store.ts';
import type {Meter} from '../sync/meter.ts';
import {validTranspose,type Anchor} from '../sync/sync.ts';
import type {Replay,Section} from '../sync/repeat.ts';

export type Timing={anchors:Anchor[];meter?:Meter;transpose?:number;repeat?:'original'|{sections:Section[];replays:Replay[]}};
export type Settings={
  capoOverride?:number;
  timing?:Timing;
  practice?:{order:number[];layout?:Boundary[];lead:boolean};
};
export type Identity={scoreId:string;recordingId:string;track:number};
export function identity(song:Song):Identity{
  const b=song.backing;
  return {scoreId:song.scoreId,recordingId:b?(b.kind==='youtube'?'youtube.':'')+b.id:'',track:song.track};
}
export function syncKey(id:Identity){
  return id.recordingId?'guitar-detect.sync.v1.'+id.scoreId+'.'+id.recordingId:'';
}
export const validId=(id:Identity)=>id&&isHash(id.scoreId)&&typeof id.recordingId==='string'&&
  (!id.recordingId||isHash(id.recordingId)||/^youtube\.[\w-]{11}$/.test(id.recordingId))&&
  Number.isSafeInteger(id.track)&&id.track>=0&&id.track<1024;
function invalid():never{throw Error(tr('Invalid project data.'));}
// Reconstruct only fields that are part of the transfer protocol. Never transmit
// a local Profile, storage keys, filenames, reports, audio prints or device settings.
export function cleanTiming(t:Timing):Timing{
  if(t?.meter!==undefined&&!['3/4','4/4','6/8'].includes(t.meter))invalid();
  if(t?.transpose!==undefined&&!validTranspose(t.transpose))invalid();
  let anchors:Anchor[];
  try{anchors=cleanAnchors(t?.anchors);}catch{invalid();}
  const result:Timing={anchors,meter:t.meter,transpose:t.transpose};
  const r=t.repeat;
  if(r==='original')result.repeat=r;
  else if(r!==undefined){
    if(!Array.isArray(r?.sections)||!Array.isArray(r.replays)||r.sections.length>3000||r.replays.length>50000)invalid();
    result.repeat={sections:r.sections.map(({first,end,missing,period})=>{
      if(![first,end,missing].every(bar)||missing<1||end<=first+missing||(period!==undefined&&(!bar(period)||!period)))invalid();
      return {first,end,missing,period};
    }),replays:r.replays.map(({from,to})=>{
      if(!time(from)||!time(to)||from>=to)invalid();
      return {from,to};
    })};
  }
  return result;
}
export function cleanSettings(input:Settings):Settings{
  const result:Settings={};
  if(input.capoOverride!==undefined){
    if(!Number.isInteger(input.capoOverride)||input.capoOverride<0||input.capoOverride>24)invalid();
    result.capoOverride=input.capoOverride;
  }
  if(input.timing)result.timing=cleanTiming(input.timing);
  const p=input.practice;
  if(p){
    if(typeof p.lead!=='boolean'||!Array.isArray(p.order)||!p.order.length||p.order.length>50000||
      !p.order.every(n=>bar(n)&&n>0)||(p.layout&&(!validLayout(p.layout,p.order.length)||p.layout.some(b=>b.name.length>100))))invalid();
    result.practice={lead:p.lead,order:p.order,layout:p.layout?.map(({start,name})=>({start,name}))};
  }
  return result;
}
const partPrefix=(id:Identity)=>'parts.'+(syncKey(id)||id.scoreId)+'.'+id.track+'.';
export function settingsFor(song:Song):Settings{
  const id=identity(song),key=syncKey(id);
  const data=key&&JSON.parse(records.getItem(key)??'null');
  const result:Settings={capoOverride:song.capoOverride};
  if(data){
    const repeat=records.getItem(key+'.repeat');
    result.timing={anchors:Array.isArray(data)?data:data.anchors,
      meter:(records.getItem(key+'.meter')||undefined) as Meter|undefined,
      transpose:Number(records.getItem(key+'.transpose'))||undefined,
      repeat:repeat==='original'?repeat:repeat?JSON.parse(repeat):undefined};
  }
  const prefix=partPrefix(id);
  for(const name of Object.keys(localStorage)){
    if(!name.startsWith('fq.'+prefix))continue;
    const saved=read<{layout?:Boundary[]}|null>(name.slice(3),null);
    if(!saved)continue;
    result.practice={order:name.slice(3+prefix.length).split(',').map(Number),layout:saved.layout,
      lead:read('lead.'+id.scoreId+'.'+id.track,read('coachLead',true))};
    if(saved.layout)break;
  }
  return cleanSettings(result);
}
export function timingRecords(song:Song,timing?:Timing,linkedDuration?:number){
  const key=syncKey(identity(song));
  const result=new Map<string,string>();
  if(!key||!timing?.anchors.length)return result;
  const local=records.getItem(key);
  if(local&&local!=='[]')return result;
  if(song.backing?.kind==='youtube'&&linkedDuration!==undefined){
    // Validate the actual video length before promoting this to a saved sync.
    result.set(key+'.reference',JSON.stringify({duration:linkedDuration,anchors:timing.anchors}));
    return result;
  }
  result.set(key,JSON.stringify(timing.anchors));
  result.set(key+'.meter',timing.meter??'');
  result.set(key+'.transpose',String(timing.transpose??0));
  result.set(key+'.repeat',typeof timing.repeat==='object'?JSON.stringify(timing.repeat):timing.repeat??'');
  return result;
}
export function restorePractice(song:Song,settings:Settings){
  const p=settings.practice;
  if(!p)return true;
  const key=partPrefix(identity(song))+p.order.join(',');
  const lead='lead.'+song.scoreId+'.'+song.track;
  const current=read<{layout?:Boundary[]}|null>(key,null);
  if(p.layout&&!current?.layout&&!save(key,{progress:{best:{},learned:[]},...current,layout:p.layout}))return false;
  return read(lead,null)!==null||save(lead,p.lead);
}
