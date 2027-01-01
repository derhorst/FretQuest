import type {Fretboard} from 'fretted';
import {caged,type Lesson} from './course.ts';
import {courseTarget} from './course-target.ts';
import {lessonMeter,pickingFinger} from './lesson-rhythm.ts';
import {isLegato} from './listening.ts';
import {tr} from '../i18n/i18n.ts';

// Only scroll when a cue is clipped. Keep the current row and its chord
// names visible if the next row cannot also fit on a short screen.
export function lessonScroll(top:number,bottom:number,header:number,height:number){
  if(top<header)return Math.floor(top-header-8);
  if(bottom<=height)return 0;
  const room=Math.max(0,Math.floor(top-header-8));
  return Math.min(room,Math.ceil(bottom+8-height));
}

export function lessonScore(input:Lesson|Lesson[],board:Fretboard,previous?:{roundCount?:number;barCount:number}){
  const rounds=Array.isArray(input)?input:[input];
  if(!rounds.length||rounds.some(round=>round.recall||round.id.startsWith('ear')||!round.steps.length))return;
  const {perBar,duration,meter,free,attacks}=lessonMeter(rounds[0]);
  const labels:string[]=[];
  const hand:string[]=[];
  const bars:string[]=[];
  for(const [index,round] of rounds.entries()){
    const tokens=round.steps.map((step,i)=>{
      const target=courseTarget(step,board);
      const notes=target.positions.map(p=>p.fret+'.'+(board.strings-p.string));
      const chord=caged.has(step)?'C ('+step.slice(2)+')':target.data;
      const grip=round.picking&&i%perBar===0?round.picking[i/perBar]:'';
      labels.push(notes.length>1?chord:grip);
      const stroke=attacks[i%perBar];
      hand.push(round.picking?pickingFinger(step).symbol:stroke?(stroke.up?'↑':'↓'):'');
      const slur=i+1<round.steps.length&&isLegato(round,i+1)?'{h}':'';
      const value=stroke?.duration??duration;
      return (notes.length>1?'('+notes.join(' ')+')':notes[0]+slur)+'.'+value;
    });
    // Keep each round on a bar boundary, including shortened repair phrases.
    for(let i=0;i<tokens.length;i+=perBar){
      const group=tokens.slice(i,i+perBar);
      while(!free&&group.length<perBar)group.push('r.'+(attacks[group.length]?.duration??duration));
      const number=(previous?.roundCount??0)+index+1;
      const section=i===0&&(previous?.roundCount!==undefined||rounds.length>1)?'\\section "'+tr('Round ')+number+'" ':'';
      bars.push(section+group.join(' '));
    }
  }
  const firstBar=previous?'\\barNumber '+(previous.barCount+1)+' ':'';
  return {
    labels,hand,duration,free,continuation:previous?.roundCount!==undefined,roundCount:rounds.length,barCount:bars.length,
    tex:'\\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) \\ts '+meter+' '+firstBar+bars.join(' | ')
  };
}
