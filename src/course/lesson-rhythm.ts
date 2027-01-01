import type {Lesson} from './course.ts';
import {recoverySteps} from '../progress/training.ts';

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
  if(!lesson.picking&&!lesson.strum&&lesson.hold!=='bar')return {steps:recoverySteps(lesson.steps,index)};
  // Repeat whole bars so the thumb, chord and stroke direction stay aligned.
  // Include the lead-in when the mistake was right at the bar line.
  const {perBar}=lessonMeter(lesson);
  const from=Math.floor(Math.max(0,index-1)/perBar),end=Math.floor(index/perBar)+1;
  const steps=lesson.steps.slice(from*perBar,end*perBar);
  const grips=lesson.picking?.slice(from,end);
  return {steps:[...steps,...steps,...steps],picking:grips&&[...grips,...grips,...grips]};
}
