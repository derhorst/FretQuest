import {tr} from '../i18n/i18n.ts';
import {noteName,type Fretboard} from 'fretted';
import {chordTarget} from '../drills/chord-drill.ts';
import {caged} from './course.ts';

const extraGrips=new Map<string,[string,string]>([
  ['Asus4',['x02230','--124-']],
  ['Fsmall',['xx3211','--3211']],['G5',['355xxx','134---']],['A5',['577xxx','134---']],
  ['C5',['x355xx','-134--']],['D5',['x577xx','-134--']],
  // Compact G, B and high e string voicings. The suffix identifies the bass.
  ['C/G',['xxx010','----1-']],['C/E',['xxx988','---211']],
  ['C:triad',['xxx553','---341']],['Cm:triad',['xxx543','---321']],
  ['F/C',['xxx565','---121']],['G/D',['xxx787','---121']],
  ['Am/C',['xxx555','---111']],['G/B',['xxx433','---211']],
  ['C7',['x32310','-3241-']],['Dm7',['xx0211','---211']],
  ['Am7',['x02010','--2-1-']],['Gmaj7',['320002','32---1']]
]);

export function courseTarget(step:string,board:Fretboard){
  if(step==='AnchorA')return chordTarget('A',board,true);
  const form=caged.get(step)??extraGrips.get(step);
  if(form){
    const positions=board.positionsFromShape(form[0]).map(p=>({
      ...p,finger:p.fret?Number(form[1][p.string]):undefined
    }));
    const data=caged.has(step)?tr('C major · ')+tr('{letter} shape').replace('{letter}',step.slice(2))
      :step==='Fsmall'?tr('F (small)'):tr(step.replace(':triad',''));
    return {data,positions,notes:board.notesAt(positions)};
  }
  if(!/^[1-6]\d{1,2}$/.test(step)) return chordTarget(step,board);
  const positions=[{string:6-Number(step[0]),fret:Number(step.slice(1))}];
  return {data:noteName(board.notesAt(positions)[0]),positions,notes:board.notesAt(positions)};
}

// Keep the window stable throughout a scale, but follow individual CAGED shapes.
export function firstFret(frets:number[]){
  const high=Math.max(...frets);
  return high<=4?0:Math.min(...frets);
}
