import type {Lesson} from './course.ts';
import {questions} from './ear-drills.ts';
import {variation} from './listening.ts';

export function roundCount(l:Lesson,length:string){
  if(length==='short')return 1;
  // Listening and identifying a sound takes longer than playing one note.
  const standard=l.id.startsWith('ear') ? (l.recall?2:3) : Math.ceil(18/l.steps.length);
  return length==='intensive'?standard*2:standard;
}

export function lessonRounds(l:Lesson,length:string){
  return Array.from({length:roundCount(l,length)},()=>{
    const quiz=questions(l.id);
    const lesson=quiz.length?{...l,steps:quiz.flatMap(q=>q.steps)}:variation(l);
    return {lesson,quiz};
  });
}
