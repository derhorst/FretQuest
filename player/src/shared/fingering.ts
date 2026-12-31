import {tr} from '../i18n/i18n.ts';
import type { FretPosition } from 'fretted';

export interface GripNote extends FretPosition {
  /** Guitar Pro left hand, 0 = thumb and 1–4 = index through little finger. */
  finger?: number;
}

export const fingerNames = [tr('Thumb'), tr('Index finger'), tr('Middle finger'), tr('Ring finger'), tr('Little finger')];
export const fingerSymbol = (finger:number) => finger === 0 ? 'D' : String(finger);

/** Look at the neighbouring notes to estimate the hand position for a melody. */
export function handPosition(fret:number, nearby:readonly number[]) {
  if (fret<=4) return 1;
  const close=nearby.filter(n=>n>0 && Math.abs(n-fret)<=3);
  return Math.min(fret,...close);
}

/** Keep written fingers fixed. Search only when opening the diagram. */
export function fingering(notes:readonly GripNote[], start?:number): Map<number,number> {
  const pressed=notes.filter(n=>n.fret>0).sort((a,b)=>a.string-b.string);
  const written=new Map<number,number>();
  for(const n of pressed) if(n.finger!==undefined) written.set(n.string,n.finger);
  if(written.size===pressed.length) return written;
  const low=Math.min(...pressed.map(n=>n.fret));
  const high=Math.max(...pressed.map(n=>n.fret));
  if(high-low>4 || pressed.length>8) return written;
  const base=start ?? (high<=4 ? 1 : low);
  const current=new Map(written);
  let best=written, cost=Infinity;

  function search(index:number, penalty:number) {
    if(penalty>=cost) return;
    if(index===pressed.length){
      best=new Map(current);
      cost=penalty;
      return;
    }
    const note=pressed[index];
    if(note.finger!==undefined) return search(index+1,penalty);
    for(let finger=1;finger<=4;finger++){
      const preferred=note.fret-base+1;
      let extra=Math.abs(finger-preferred)+(finger<preferred ? 0.1 : 0);
      let possible=true;
      for(const other of pressed){
        const assigned=current.get(other.string);
        if(!assigned) continue; // thumb or unassigned
        if(assigned===finger){
          // A barré must never cover an open or lower note between its ends.
          const left=Math.min(note.string,other.string), right=Math.max(note.string,other.string);
          if(other.fret!==note.fret || notes.some(n=>n.string>left && n.string<right && n.fret<note.fret)){
            possible=false;
            break;
          }
          extra+=finger===1 ? 2 : 5;
        } else if((note.fret-other.fret)*(finger-assigned)<0){
          possible=false;
          break;
        } else if(note.fret===other.fret && (note.string-other.string)*(finger-assigned)<0){
          extra+=2;
        }
      }
      if(!possible) continue;
      current.set(note.string,finger);
      search(index+1,penalty+extra);
      current.delete(note.string);
    }
  }
  search(0,0);
  return best;
}
