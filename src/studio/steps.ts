import {emptyFrets,put,units,type Arrangement,type Hit} from './arrangement.ts';

export type Position={part:number;bar:number;at:number};

// Keep finer notes accessible after the grid changes. A beat between grid lines
// never hides a note or changes the onset of the notes around it.
export function steps(hits:Hit[],size:number,spacing:number){
  const grid=Array.from({length:Math.ceil(size/spacing)},(_,i)=>i*spacing);
  return [...new Set([...grid,...hits.map(h=>h.at)])].sort((a,b)=>a-b);
}

export function adjacent(doc:Arrangement,current:Position,spacing:number,direction:1|-1):Position|undefined{
  let {part,bar,at}=current;
  const size=units(doc.meter);
  const bars=doc.parts[doc.order[part]].bars;
  const ticks=steps(bars[bar],size,spacing);
  if(direction>0){
    const next=ticks.find(t=>t>at);
    if(next!==undefined)return {part,bar,at:next};
    if(bar+1<bars.length)return {part,bar:bar+1,at:0};
    if(part+1<doc.order.length)return {part:part+1,bar:0,at:0};
  }else{
    const previous=ticks.filter(t=>t<at).at(-1);
    if(previous!==undefined)return {part,bar,at:previous};
    if(!bar){
      if(!part)return;
      part--;
      bar=doc.parts[doc.order[part]].bars.length;
    }
    bar--;
    const prior=doc.parts[doc.order[part]].bars[bar];
    return {part,bar,at:steps(prior,size,spacing).at(-1)!};
  }
}

// Editing one cell must preserve the other strings at the same instant.
export function setFret(list:Hit[],at:number,string:number,value:string){
  if(value!==''&&(!/^\d{1,2}$/.test(value)||Number(value)>24))return false;
  const index=list.findIndex(h=>h.at===at);
  const old=list[index];
  const frets=old?.frets.slice()??emptyFrets();
  const fret=value===''?-1:Number(value);
  if(frets[string]===fret)return false;
  frets[string]=fret;
  if(frets.every(n=>n<0))list.splice(index,1);
  else put(list,{at,frets,words:old?.words});
  return true;
}
