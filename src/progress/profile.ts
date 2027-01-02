import {read,save} from './storage.ts';
export {read,save} from './storage.ts';
import {finishSelection} from './setlist.ts';
import {skillFor} from './training.ts';
import {day,dayKey,dailyXP} from './daily-goals.ts';
export {day,dayKey,dailyXP} from './daily-goals.ts';
import {writable} from 'svelte/store';
import {defaultClickVolume} from '../audio/count-in.ts';
import {recognitionOptions,type Recognition} from '../audio/recognition.ts';
import {language} from '../i18n/i18n.ts';
import {records} from './shared.ts';
import {course} from '../course/course.ts';
import {readStars,xpPerStar} from '../course/lesson-rating.ts';

export const ui=(en:string,de:string)=>language==='de'?de:en;
export const defaults={guitar:'',threshold:-55,clickVolume:defaultClickVolume,recognition:'relaxed' as Recognition,light:true,device:'',tuning:'standard' as 'standard'|'dropD'|'halfStepDown'|'dadgad'|'openG',capo:0,left:false,
  fingers:true,labels:'notes',motion:true,contrast:false,bpm:50,step:5,passes:2,window:90,debug:false};
export const prefs={...defaults,...read('preferences',defaults)};
export const recognition=recognitionOptions(prefs.recognition);
export function stylePreferences(){
  for(const [key,value] of Object.entries({light:prefs.light,left:prefs.left,noMotion:!prefs.motion,contrast:prefs.contrast,noFingers:!prefs.fingers,debug:prefs.debug}))
    document.documentElement.classList.toggle(key,value);
}
export const changed=writable(0);
export const focusPlay=writable(false);
export const pauseGame=writable<()=>void>(()=>{});
export function profile(now=new Date()){
  const week=Array.from({length:7},(_,i)=>day(dayKey(now,i-6)));
  let streak=0;
  for(let i=week[6].hits?0:1;i<3660&&day(dayKey(now,-i)).hits;i++)streak++;
  let xp=read('dailyXP',0);
  try{for(const l of course)xp+=readStars(records.getItem('guitar-detect.learn.v1.'+l.id))*xpPerStar;}catch{/* No records yet. */}
  return {week,streak,xp,level:1+Math.floor(xp/500)};
}
export type Activity={label:string;href:string};
export type Challenge=Activity & {errors:number;hits:number;updated:number};
let lastAt=0,lastUrl='';
export function stopTracking(){lastAt=0;}
export function track(label:string,kind:'hit'|'miss'|'finish'|'perfect',link?:string){
  const href=link??location.pathname.split('/').pop()+location.search+location.hash;
  const now=Date.now(),d=day(),before=dailyXP(d);
  if(lastAt&&lastUrl===href&&now-lastAt<30000)d.ms+=Math.max(0,now-lastAt);
  lastAt=now;lastUrl=href;
  if(kind==='hit'||kind==='miss'){
    const skill=skillFor(href);
    const key='skills.'+dayKey();
    const counts=read<Record<string,{hits:number;errors:number}>>(key,{});
    const line=counts[skill]??={hits:0,errors:0};
    if(kind==='hit')line.hits++;else line.errors++;
    save(key,counts);
  }
  if(kind==='hit')d.hits++;
  else if(kind==='miss')d.errors++;
  else {d.drills++;if(kind==='perfect')d.perfect++;stopTracking();finishSelection(href);}
  if(save('day.'+dayKey(),d)&&dailyXP(d)>before)save('dailyXP',read('dailyXP',0)+dailyXP(d)-before);
  save('resume',{label,href});
  const list=read<Challenge[]>('challenges',[]);
  const item=list.find(x=>x.href===href)??{href,label,hits:0,errors:0,updated:now};
  if(kind==='miss')item.errors++;
  if(kind==='hit')item.hits++;
  save('challenges',[{...item,label,updated:now},...list.filter(x=>x.href!==href)].slice(0,60));
  changed.update(n=>n+1);
}
export function safeLink(href:string){
  return /^(learn|frets|chords|ear|practice|scales|songs)\.html([?#]|$)/.test(href);
}
export function forgetActivity(href:string){
  if(read<Activity|null>('resume',null)?.href===href)save('resume',null);
  save('challenges',read<Challenge[]>('challenges',[]).filter(c=>c.href!==href));
}
export function recommendations(){
  return read<Challenge[]>('challenges',[]).filter(c=>c.errors&&safeLink(c.href))
    .sort((a,b)=>b.errors/(b.hits+5)-a.errors/(a.hits+5)).slice(0,3);
}
