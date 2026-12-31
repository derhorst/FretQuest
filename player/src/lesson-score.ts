import type {Fretboard} from 'fretquest';
import type {Lesson} from './course.ts';
import {courseTarget} from './course-target.ts';

export function lessonScore(lesson:Lesson,board:Fretboard){
  const {id,steps}=lesson;
  if(lesson.recall||!steps.length)return;
  // Only prescribe a rhythm where it matches the instructions.
  let perBar=4,duration=4,meter='4 4';
  if(lesson.rhythm==='waltz'){perBar=3;meter='3 4';}
  else if(lesson.rhythm==='halves'||id==='final1'||id==='jazz3'){perBar=2;duration=2;}
  else if(id==='blues3'){perBar=1;duration=1;}
  else if(id==='beat3'){perBar=6;duration=8;meter='6 8';}
  else if(lesson.rhythm==='eighths'||id==='beat2'||id.startsWith('pick')){perBar=8;duration=8;}
  else if(!lesson.rhythm&&!/^(solo[1-4]|beat1|scale[1-6]|blues1|open3|chord4|jazz2)$/.test(id))return;
  const labels:string[]=[];
  const tokens=steps.map(step=>{
    const target=courseTarget(step,board);
    const notes=target.positions.map(p=>p.fret+'.'+(board.strings-p.string));
    labels.push(notes.length>1?target.data:'');
    return (notes.length>1?'('+notes.join(' ')+')':notes[0])+'.'+duration;
  });
  const bars=[];
  for(let i=0;i<tokens.length;i+=perBar){
    const group=tokens.slice(i,i+perBar);
    while(group.length<perBar)group.push('r.'+duration);
    bars.push(group.join(' '));
  }
  return {labels,duration,tex:'\\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) \\ts '+meter+' '+bars.join(' | ')};
}
