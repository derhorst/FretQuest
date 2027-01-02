import type {Review} from './training.ts';
import {readStars,starRecord} from '../course/lesson-rating.ts';
import {dailyXP} from './daily-goals.ts';
import {records,storeRecord} from './shared.ts';
type Snapshot=Record<string,string>;
const shared=/^guitar-detect\.(learn|rank|frets|scale-best|chords)\.v1\./;
const stats=/^fq\.(dailyXP$|sessions$|badge\.[1-7]$|day\.\d{4}-\d\d-\d\d$|skills\.\d{4}-\d\d-\d\d$|bars\..+|tempo\..+|rhythmLevel$|earLevel\.ear\d+$|reviews$)/;
export function snapshot(){
  const data:Snapshot={};
  for(let i=0;i<records.length;i++){
    const key=records.key(i);
    if(key&&shared.test(key))data[key]=records.getItem(key)!;
  }
  for(const key of Object.keys(localStorage))if(stats.test(key))data[key]=localStorage.getItem(key)!;
  return data;
}
const count=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1e13?n:0;
// Repeated transfers are idempotent. Shared counters use the higher observation.
function merge(key:string,a:string|undefined,b:string){
  if(key.startsWith('guitar-detect.learn.'))return starRecord(Math.max(readStars(a),readStars(b)));
  if(key.startsWith('fq.badge.'))return String(a==='true'||b==='true');
  if(key.startsWith('fq.earLevel.')||key==='fq.rhythmLevel')return String(Math.min(2,Math.floor(Math.max(count(Number(a)),count(Number(b))))));
  if(key.startsWith('fq.bars.')){
    const left=JSON.parse(a??'[]'),right=JSON.parse(b);
    if(!Array.isArray(right)||right.some(row=>!Array.isArray(row)||row.length!==4||!Number.isSafeInteger(row[0])||row[0]<1))throw Error('bars');
    // Timelines with different repeat counts cannot share occurrence offsets.
    if(a&&(left.length!==right.length||right.some((row,i)=>left[i]?.[0]!==row[0])))return a;
    return JSON.stringify(right.map(([bar,hits,errors,best],i)=>[
      bar,Math.max(count(hits),count(left[i]?.[1])),Math.max(count(errors),count(left[i]?.[2])),
      Math.max(Math.min(100,count(best)),count(left[i]?.[3]))
    ]));
  }
  if(key==='fq.reviews'){
    const items:Record<string,Review>=Object.create(null);
    for(const src of [a,b])for(const [id,r] of Object.entries(JSON.parse(src??'{}')??{}) as [string,Review][]){
      if(/^[a-z]+\d+$/.test(id)&&/^\d{4}-\d\d-\d\d$/.test(r?.last)&&/^\d{4}-\d\d-\d\d$/.test(r?.due)&&count(r.interval)>0){
        const prev=items[id];
        if(!prev||prev.last<r.last||(prev.last===r.last&&prev.due>r.due)){
          items[id]={last:r.last,due:r.due,interval:Math.min(30,r.interval),errors:count(r.errors)};
        }
      }
    }
    return JSON.stringify(items);
  }
  if(key.startsWith('fq.day.')||key.startsWith('fq.skills.')){
    const left=JSON.parse(a??'{}'),right=JSON.parse(b);
    const line=(x:any,y:any)=>Object.fromEntries(['hits','errors','perfect','drills','ms'].map(k=>[k,Math.max(count(x?.[k]),count(y?.[k]))]));
    return JSON.stringify(key.startsWith('fq.day.')?line(left,right):Object.fromEntries(['rhythm','chords','ear','speed','neck'].map(k=>[k,line(left?.[k],right?.[k])])));
  }
  if(key.startsWith('guitar-detect.rank.')||key.startsWith('fq.tempo.')||key==='guitar-detect.chords.v1.changes'){
    const rows=[...JSON.parse(a??'[]'),...JSON.parse(b)];
    const entries=new Map<string,any>();
    for(const row of rows){
      if(key==='guitar-detect.chords.v1.changes'){
        if(typeof row?.from!=='string'||typeof row?.to!=='string')continue;
        const id=row.from+'/'+row.to,old=entries.get(id);
        entries.set(id,{from:row.from,to:row.to,hits:Math.max(count(row.hits),count(old?.hits)),errors:Math.max(count(row.errors),count(old?.errors))});
      }else if(count(row?.date)){
        if(key.startsWith('fq.tempo.')&&count(row.bpm)&&typeof row.label==='string')entries.set(String(row.date),{date:row.date,bpm:row.bpm,label:row.label});
        else if(key.startsWith('guitar-detect.rank.'))entries.set(row.date+'/'+row.points,{date:row.date,points:count(row.points)});
      }
    }
    const list=[...entries.values()];
    return JSON.stringify(key.startsWith('guitar-detect.rank.')?list.sort((x,y)=>y.points-x.points).slice(0,10):key.startsWith('fq.tempo.')?list.sort((x,y)=>x.date-y.date).slice(-120):list);
  }
  return String(Math.max(count(Number(a)),count(Number(b))));
}
export function combine(local:Snapshot,remote:unknown){
  if(!remote||typeof remote!=='object'||Array.isArray(remote))throw Error('format');
  const data={...local};
  let valid=false;
  for(const [key,value] of Object.entries(remote)){
    if((!stats.test(key)&&!shared.test(key))||typeof value!=='string')continue;
    data[key]=merge(key,data[key],value);
    valid=true;
  }
  if(!valid&&Object.keys(remote).length)throw Error('format');
  const xp=Object.keys(data).filter(key=>key.startsWith('fq.day.')).reduce((n,key)=>n+dailyXP(JSON.parse(data[key])),0);
  if(xp>count(Number(data['fq.dailyXP'])))data['fq.dailyXP']=String(xp);
  return data;
}
export function restore(data:Snapshot){
  for(const [key,value] of Object.entries(data)){
    if(shared.test(key))storeRecord(key,value);
    else if(stats.test(key))localStorage.setItem(key,value);
  }
}
export async function exchange(address:string,user:string,password:string){
  const url=new URL(address);
  if(url.protocol!=='https:'||url.username||url.password||!url.pathname.endsWith('.json'))throw Error('url');
  const headers=new Headers();
  if(user)headers.set('Authorization','Basic '+btoa(Array.from(new TextEncoder().encode(user+':'+password),b=>String.fromCharCode(b)).join('')));
  const options={headers,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'} as const;
  const response=await fetch(url,options);
  if(!response.ok&&response.status!==404)throw Error('GET '+response.status);
  const remote=response.ok?await response.json():{};
  // Keep existing files readable on devices running the previous app.
  const format=remote?.format==='FretQuest-1'?'FretQuest-1':'Fretted-1';
  if(response.ok&&(remote?.format!==format||!remote.data||!response.headers.get('etag')))throw Error('etag');
  const merged=combine(snapshot(),response.ok?remote.data:{});
  if(response.ok)headers.set('If-Match',response.headers.get('etag')!);
  else headers.set('If-None-Match','*');
  headers.set('Content-Type','application/json');
  const saved=await fetch(url,{...options,method:'PUT',body:JSON.stringify({format,data:merged})});
  if(!saved.ok)throw Error('PUT '+saved.status);
  // Keep attempts made in another local tab during the network round trip.
  restore(combine(snapshot(),merged));
}
