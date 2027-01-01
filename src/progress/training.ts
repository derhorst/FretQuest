import {dayKey} from './daily-goals.ts';

export const skillNames=['rhythm','chords','ear','speed','neck'] as const;
export type Skill=typeof skillNames[number];
export function skillFor(href:string):Skill{
  const path=href.split('?')[0];
  const id=new URLSearchParams(href.split('?')[1]).get('lesson')??'';
  if(href.startsWith('ear.html#rhythm'))return 'rhythm';
  if(path==='ear.html'||/^ear/.test(id))return 'ear';
  if(path==='chords.html'||/^(chord|open|sound|check|caged|barre|rock|jazz|color|voicing|guide|keys|triad|arrange)/.test(id))return 'chords';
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
  // One pass through the change. The practice clock handles repetitions.
  const start=Math.max(0,index-1);
  return steps.slice(start,start+2);
}
// Durations are whole minutes. Keep a chord change round at exactly one minute.
const plans={
  5: {warmup:1,chords:1,course:3},
  10:{warmup:1,chords:2,course:4,song:3},
  15:{warmup:2,chords:3,course:4,ear:2,song:4},
  30:{warmup:3,chords:3,course:6,technique:4,rhythm:4,ear:3,song:7}
};
export type Slot=keyof typeof plans[30];
export const planLengths=Object.keys(plans).map(Number);
export function planSteps(minutes:number){
  const plan=planLengths.includes(minutes)?plans[minutes as keyof typeof plans]:plans[15];
  return Object.entries(plan).map(([slot,length])=>({slot:slot as Slot,seconds:length*60}));
}
export function planSeconds(minutes:number){
  return planSteps(minutes).map(step=>step.seconds);
}
// Sessions saved before variable-length plans used the row number as their identity.
export type Block={slot?:Slot;name:string;label:string;href:string;seconds:number};
export function validBlock(block:Block){
  return block && typeof block.name==='string' && typeof block.label==='string' &&
    typeof block.href==='string' && /^(learn|ear|practice|chords)\.html\?/.test(block.href) &&
    Number.isFinite(block.seconds) && block.seconds>0;
}
export function validPlan(blocks:Block[]){
  return Array.isArray(blocks)&&blocks.every(validBlock)&&planLengths.some(n=>{
    const steps=planSteps(n);
    return steps.length===blocks.length && steps.every(({slot},i)=>blocks[i].slot===slot ||
      (n===15 && blocks[i].slot===undefined));
  });
}
export type Session={blocks:Block[];pos:number;left:number;paused:boolean;finished:number;completed?:boolean};
// Keep existing timers resumable when the app updates in an open tab.
export const sessionKey='FretQuest.training';
export function readSession():Session|undefined{
  try {
    const s:Session=JSON.parse(sessionStorage.getItem(sessionKey)??'null');
    if(!validPlan(s?.blocks)||!Number.isInteger(s.pos)||s.pos<0||s.pos>=s.blocks.length||
      !Number.isFinite(s.left)||s.left<0||(s.left===0&&s.completed!==true))return;
    return s;
  }catch{}
}
export function currentSession(href:string){
  const s=readSession();
  if(s&&s.blocks[s.pos].href===href)return s;
}
export function nextBlock(s:Session,completed:boolean):Session|undefined{
  const next=s.blocks[s.pos+1];
  if(next)return {blocks:s.blocks,pos:s.pos+1,left:next.seconds,paused:false,finished:s.finished+Number(completed)};
}
export function saveSession(s:Session){
  sessionStorage.setItem(sessionKey,JSON.stringify(s));
}
export function runSession(s:Session){
  saveSession(s);
  location.href=s.blocks[s.pos].href;
}
