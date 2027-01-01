import {tr} from '../i18n/i18n.ts';
import {records} from '../progress/shared.ts';
import {read,save} from '../progress/storage.ts';
import {validLayout,type Boundary} from '../playback/song-parts.ts';
import type {Song} from '../library/song-store.ts';
import type {Meter} from '../sync/meter.ts';
import type {Anchor} from '../sync/sync.ts';
import type {Replay,Section} from '../sync/repeat.ts';

export type Timing={anchors:Anchor[];meter?:Meter;repeat?:'original'|{sections:Section[];replays:Replay[]}};
export type Settings={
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
export const isHash=(value:string)=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const validId=(id:Identity)=>id&&isHash(id.scoreId)&&typeof id.recordingId==='string'&&
  (!id.recordingId||isHash(id.recordingId)||/^youtube\.[\w-]{11}$/.test(id.recordingId))&&
  Number.isSafeInteger(id.track)&&id.track>=0&&id.track<1024;
function invalid():never{throw Error(tr('Invalid project data.'));}
const time=(x:number)=>Number.isFinite(x)&&x>=0&&x<=86400;
const bar=(x:number)=>Number.isInteger(x)&&x>=0&&x<=50000;

// Reconstruct only fields that are part of the transfer protocol. Never transmit
// a local Profile, storage keys, filenames, reports, audio prints or device settings.
export function cleanTiming(t:Timing):Timing{
  if(!Array.isArray(t?.anchors)||t.anchors.length>50001||
    (t.meter!==undefined&&!['3/4','4/4','6/8'].includes(t.meter)))invalid();
  const anchors=t.anchors.map((a,i)=>{
    const prev=t.anchors[i-1];
    if(!a||!bar(a.bar)||!time(a.seconds)||(prev&&(a.bar<=prev.bar||a.seconds<=prev.seconds))||
      (a.confidence!==undefined&&(!Number.isFinite(a.confidence)||a.confidence<0||a.confidence>1))||
      (a.scoreOrigin!==undefined&&!time(a.scoreOrigin)))invalid();
    return {bar:a.bar,seconds:a.seconds,confidence:a.confidence,scoreOrigin:a.scoreOrigin,uncertain:a.uncertain===true||undefined};
  });
  const result:Timing={anchors,meter:t.meter};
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
  const result:Settings={};
  if(data){
    const repeat=records.getItem(key+'.repeat');
    result.timing={anchors:Array.isArray(data)?data:data.anchors,
      meter:(records.getItem(key+'.meter')||undefined) as Meter|undefined,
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
export function timingRecords(song:Song,timing?:Timing){
  const key=syncKey(identity(song));
  const result=new Map<string,string>();
  if(!key||!timing?.anchors.length)return result;
  const local=records.getItem(key);
  if(local&&local!=='[]')return result;
  result.set(key,JSON.stringify(timing.anchors));
  result.set(key+'.meter',timing.meter??'');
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
