import type {Lesson} from './course.ts';
import {recoverySteps} from '../progress/training.ts';

// Only make time a pass condition when keeping the pulse is part of the task.
// Other exercises may use the same notation to teach fingering at a free pace.
export function timedLesson(lesson:Lesson){
  return !!lesson.strum || !!lesson.picking ||
    /^(beat[1-3]|time[1-4]|walk[34]|barre2|blues3|shuffle[12]|study[134]|final1)$/.test(lesson.id);
}

export function startingTempo(lesson:Lesson,saved?:number){
  const slow=lesson.picking||lesson.strum?.includes('U')||lessonMeter(lesson).duration===8;
  return typeof saved==='number'&&Number.isFinite(saved)
    ? Math.max(35,Math.min(120,Math.round(saved))) : slow?55:80;
}

// Written string 1 is high e. Thumb, index, middle and ring are p, i, m, a.
export function pickingFinger(step:string){
  const index=Math.max(0,4-Number(step[0]));
  return {index,symbol:'pima'[index]};
}

// One entry per sounded attack. A silent hand movement lengthens the previous
// chord, so the tab, the preview and the judge all have the same step count.
function strokes(pattern:string){
  const slots=[...pattern].flatMap((direction,i)=>direction==='-'?[]:[i]);
  return slots.map((slot,i)=>({slot,up:pattern[slot]==='U',duration:8/((slots[i+1]??8)-slot)}));
}

export function lessonMeter(lesson:Lesson){
  const {id,rhythm}=lesson;
  const attacks=strokes(lesson.strum??'');
  let perBar=4,duration=4,meter='4 4',free=false;
  if(attacks.length){perBar=attacks.length;duration=attacks[0].duration;}
  else if(rhythm==='waltz'){perBar=3;meter='3 4';}
  else if(rhythm==='halves'||id==='final1'||id==='jazz3'){perBar=2;duration=2;}
  else if(id==='blues3'){perBar=1;duration=1;}
  else if(rhythm==='sixEight'||id==='beat3'){perBar=6;duration=8;meter='6 8';}
  else if(rhythm==='eighths'||id==='beat2'||id.startsWith('pick')){perBar=8;duration=8;}
  else if(!rhythm&&!/^(solo[1-4]|beat1|scale[1-6]|blues1|open3|chord4|jazz2)$/.test(id)){
    free=true;
    if(lesson.steps.length===6){perBar=2;meter='2 4';}
  }
  return {perBar,duration,meter,free,attacks};
}

export function heldGrip(lesson:Lesson,index:number,perBar:number){
  if(!/^\d/.test(lesson.steps[index]))return;
  const bar=Math.floor(index/perBar);
  if(lesson.picking)return lesson.picking[bar];
  if(lesson.hold==='bar')return lesson.steps.slice(bar*perBar,(bar+1)*perBar).find(step=>!/^\d/.test(step));
  if(lesson.hold||lesson.id.startsWith('sound')||/^chord[12]$/.test(lesson.id))
    return lesson.steps.find(step=>!/^\d/.test(step));
}

export function exampleRhythm(lesson:Lesson,bpm:number){
  const {attacks,perBar,duration,meter}=lessonMeter(lesson);
  // In compound time the metronome marks two dotted quarters per bar.
  const wholeNote=60/bpm*(meter==='6 8'?8/3:4);
  return lesson.steps.map((_,i)=>{
    const stroke=attacks[i%perBar];
    return {spacing:wholeNote/(stroke?.duration??duration),up:stroke?.up??false};
  });
}

export function repairPhrase(lesson:Lesson,index:number):Pick<Lesson,'steps'|'picking'>{
  if(!timedLesson(lesson)&&lesson.hold!=='bar')return {steps:recoverySteps(lesson.steps,index)};
  // Repeat whole bars so the thumb, chord and stroke direction stay aligned.
  // Include the lead-in when the mistake was right at the bar line.
  const {perBar}=lessonMeter(lesson);
  const from=Math.floor(Math.max(0,index-1)/perBar),end=Math.floor(index/perBar)+1;
  const steps=lesson.steps.slice(from*perBar,end*perBar);
  const grips=lesson.picking?.slice(from,end);
  return {steps:[...steps,...steps,...steps],picking:grips&&[...grips,...grips,...grips]};
}

// Prepare the first qualifying phrase immediately. Keep its rendered score
// until another transition has actually caused more trouble.
export function repairPlanner(){
  type Trouble={lesson:Lesson;index:number;count:number};
  const transitions=new Map<string,Trouble>();
  let worst:Trouble|undefined;
  return (lesson:Lesson,index:number)=>{
    const key=lesson.steps[Math.max(0,index-1)]+'>'+lesson.steps[index];
    const entry=transitions.get(key)??{lesson,index,count:0};
    entry.count++;
    transitions.set(key,entry);
    if(entry.count<2||worst&&entry.count<=worst.count)return;
    worst=entry;
    return {...entry.lesson,...repairPhrase(entry.lesson,entry.index)};
  };
}
