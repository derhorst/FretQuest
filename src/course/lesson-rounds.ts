import type {Lesson} from './course.ts';
import {questions} from './ear-drills.ts';
import {variation} from './listening.ts';
import {variations} from './course-studies.ts';

export function lessonPosition(rounds:readonly {lesson:Lesson}[],step:number){
  if(!Number.isInteger(step)||step<0)return;
  for(const [round,indexed] of rounds.entries()){
    const length=indexed.lesson.steps.length;
    if(step<length)return {round,index:step};
    step-=length;
  }
}

export function roundCount(l:Lesson,length:string){
  if(length==='short')return 1;
  // Listening rounds include identification and playback. Other exercises end on a full phrase.
  const standard=l.id.startsWith('ear') ? (l.recall?3:4) : Math.max(2,Math.ceil(36/l.steps.length));
  return length==='intensive'?standard*2:standard;
}

export function lessonRounds(l:Lesson,length:string){
  const passes=[undefined,...(variations[l.id]??[])];
  return Array.from({length:roundCount(l,length)},(_,i)=>{
    const quiz=questions(l.id);
    const alternate=length!=='short'&&l.warmup&&i<l.warmup.rounds
      ? {steps:l.warmup.steps,tip:l.warmup.tip} : passes[i%passes.length];
    const lesson=quiz.length?{...l,steps:quiz.flatMap(q=>q.steps)}:alternate?{...l,...alternate}:variation(l);
    return {lesson,quiz};
  });
}
