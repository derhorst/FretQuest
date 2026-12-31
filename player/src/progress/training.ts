import {dayKey} from './daily-goals.ts';

export const skillNames=['rhythm','chords','ear','speed','neck'] as const;
export type Skill=typeof skillNames[number];
export function skillFor(href:string):Skill{
  const path=href.split('?')[0];
  const id=new URLSearchParams(href.split('?')[1]).get('lesson')??'';
  if(href.startsWith('ear.html#rhythm'))return 'rhythm';
  if(path==='ear.html'||/^ear/.test(id))return 'ear';
  if(path==='chords.html'||/^(chord|open|sound|check|caged|barre|rock|jazz|color|voicing|guide|keys)/.test(id))return 'chords';
  if(path==='frets.html'||/^(start|neck|basics|major|link|bridge|scale)/.test(id))return 'neck';
  if(href.startsWith('practice.html?scales')||/^(gym|technique|solo)/.test(id))return 'speed';
  return 'rhythm';
}

export type Review={interval:number;due:string;last:string;errors:number};
export function schedule(previous:Review|undefined,errors:number,now=new Date()):Review{
  const last=dayKey(now);
  // Replaying on the same day should never push the due date out by several weeks.
  const interval=errors?1:previous?.last===last?previous.interval:Math.min(30,(previous?.interval??1)*2);
  return {last,interval,due:dayKey(now,interval),errors};
}
export function dueLesson(reviews:Record<string,Review>,today=dayKey()){
  return Object.keys(reviews).filter(id=>reviews[id].due<=today)
    .sort((a,b)=>reviews[a].due.localeCompare(reviews[b].due)||reviews[b].errors-reviews[a].errors)[0];
}
export function roundPace(bpm:number,misses:number,clean:number){
  return Math.min(120,Math.max(35,bpm+(misses>=2?-10:clean>=2?5:0)));
}
export function recoverySteps(steps:string[],index:number){
  const pair=steps.slice(Math.max(0,index-1),index+2);
  return [...pair,...pair,...pair];
}
const weights=[2,3,4,2,4] as const;
export const blockCount=weights.length;
export function planSeconds(minutes:number){
  return weights.map(weight=>weight*minutes*4);
}
export type Block={name:string;label:string;href:string;seconds:number};
export type Session={blocks:Block[];pos:number;left:number;paused:boolean;finished:number};
// Keep existing timers resumable when the app updates in an open tab.
export const sessionKey='FretQuest.training';
export function readSession():Session|undefined{
  try {
    const s:Session=JSON.parse(sessionStorage.getItem(sessionKey)??'null');
    if(Array.isArray(s?.blocks)&&s.blocks.length===blockCount&&Number.isInteger(s.pos)&&s.pos>=0&&s.pos<blockCount&&Number.isFinite(s.left)&&s.left>0&&s.blocks.every(b=>/^(learn|chords|ear|practice)\.html\?/.test(b.href)&&Number.isFinite(b.seconds)))return s;
  }catch{}
}
export function currentSession(){
  const s=readSession();
  if(s&&location.href===new URL(s.blocks[s.pos].href,location.href).href)return s;
}
export function nextBlock(s:Session,completed:boolean):Session|undefined{
  const next=s.blocks[s.pos+1];
  if(next)return {...s,pos:s.pos+1,left:next.seconds,paused:false,finished:s.finished+Number(completed)};
}
export function saveSession(s:Session){
  sessionStorage.setItem(sessionKey,JSON.stringify(s));
}
export function runSession(s:Session){
  saveSession(s);
  location.href=s.blocks[s.pos].href;
}
