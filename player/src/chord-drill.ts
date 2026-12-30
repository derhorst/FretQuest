import type { Fretboard, PracticeMatcher } from 'fretquest';
type Board = Pick<Fretboard,'positionsFromShape'|'notesAt'>;

// Low to high. Finger 1–4, repeated 1 indicates a barré.
export const shapes = new Map<string,[string,string]>([
  ['Em',['022000','-23---']], ['C',['x32010','-32-1-']],
  ['G',['320003','32---4']], ['D',['xx0232','---132']],
  ['Am',['x02210','--231-']], ['E',['022100','-231--']],
  ['A',['x02220','--123-']], ['Dm',['xx0231','---231']],
  ['A7',['x02020','--1-2-']], ['D7',['xx0212','---213']],
  ['E7',['020100','-2-1--']], ['G7',['3x0001','3----1']],
  ['Cmaj7',['x32000','-32---']], ['Asus2',['x02200','--12--']],
  ['Dsus4',['xx0233','---134']], ['F',['133211','134211']],
  ['Bm',['x24432','-13421']], ['B7',['x21202','-213-4']]
]);

export function chordTarget(name:string, board:Board,anchor=false){
  const [shape,standard]=shapes.get(name)!;
  const fingers=anchor&&name==='A'?'--213-':standard;
  const positions=board.positionsFromShape(shape).map(p=>({
    ...p, finger:p.fret ? Number(fingers[p.string]) : undefined
  }));
  return {data:name,positions,notes:board.notesAt(positions)};
}

export function exercise(mode:string, first:string, second:string, board:Board){
  const names=[...shapes.keys()];
  let previous='';
  return Array.from({length:10},(_,i)=>{
    let name=mode==='pair' && i%2 ? second : first;
    if(mode==='mix' && i){
      const choices=names.filter(n=>n!==previous);
      name=choices[Math.floor(Math.random()*choices.length)];
    }
    previous=name;
    return chordTarget(name,board);
  });
}

export function strictMatcher(input:PracticeMatcher): PracticeMatcher {
  return {
    match:(notes,options)=>input.match(notes,{...options,strict:true}),
    matchAttack:input.matchAttack && ((notes,options)=>input.matchAttack!(notes,{...options,strict:true}))
  };
}
