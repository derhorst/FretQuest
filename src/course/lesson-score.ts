import type {Fretboard} from 'fretted';
import type {Lesson} from './course.ts';
import {courseTarget} from './course-target.ts';
import {isLegato} from './listening.ts';
import {tr} from '../i18n/i18n.ts';

export function lessonScore(input:Lesson|Lesson[],board:Fretboard){
  const rounds=Array.isArray(input)?input:[input];
  if(!rounds.length||rounds.some(round=>round.recall||round.id.startsWith('ear')||!round.steps.length))return;
  const lesson=rounds[0],{id}=lesson;
  // Only prescribe a rhythm where it matches the instructions.
  let perBar=4,duration=4,meter='4 4',free=false;
  if(lesson.rhythm==='waltz'){perBar=3;meter='3 4';}
  else if(lesson.rhythm==='halves'||id==='final1'||id==='jazz3'){perBar=2;duration=2;}
  else if(id==='blues3'){perBar=1;duration=1;}
  else if(id==='beat3'){perBar=6;duration=8;meter='6 8';}
  else if(lesson.rhythm==='eighths'||id==='beat2'||id.startsWith('pick')){perBar=8;duration=8;}
  else if(!lesson.rhythm&&!/^(solo[1-4]|beat1|scale[1-6]|blues1|open3|chord4|jazz2)$/.test(id)){
    // Unmetered drills show the order of the grips without inventing rests.
    free=true;
    if(lesson.steps.length===6){perBar=2;meter='2 4';}
  }
  const labels:string[]=[];
  const bars:string[]=[];
  for(const [index,round] of rounds.entries()){
    const tokens=round.steps.map((step,i)=>{
      const target=courseTarget(step,board);
      const notes=target.positions.map(p=>p.fret+'.'+(board.strings-p.string));
      const chord=step.startsWith('C:')?'C ('+step.slice(2)+')':target.data;
      labels.push(notes.length>1?chord:'');
      const slur=i+1<round.steps.length&&isLegato(round,i+1)?'{h}':'';
      return (notes.length>1?'('+notes.join(' ')+')':notes[0]+slur)+'.'+duration;
    });
    // Keep each round on a bar boundary, including shortened repair phrases.
    for(let i=0;i<tokens.length;i+=perBar){
      const group=tokens.slice(i,i+perBar);
      while(!free&&group.length<perBar)group.push('r.'+duration);
      const section=i===0&&rounds.length>1?'\\section "'+tr('Round ')+(index+1)+'" ':'';
      bars.push(section+group.join(' '));
    }
  }
  return {labels,duration,free,tex:'\\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) \\ts '+meter+' '+bars.join(' | ')};
}
