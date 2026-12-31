import {tr} from '../i18n/i18n.ts';
import {writable} from 'svelte/store';
import {records} from '../progress/shared.ts';
import { positionsFor,boxLabel,scalePattern,bestVariant, roots, scaleBest, scaleId, scales, type Segment } from './scales.ts';

export type Variant = {box?:number;octaves:number;direction:string;segment?:Segment};
const arrows:Record<string,string>={both:'↕',up:'↑',down:'↓'};

function describe(v:Variant,name:string){
  const part=v.segment;
  return (v.box?boxLabel(name,v.box)+' ':v.octaves+tr(' oct. '))+arrows[v.direction]+(part?tr(' · degrees ')+part.first+'–'+part.last+' · '+part.passes+'×':'');
}

export interface GridSelection {
  current:Variant & {name:string};
  start:(root:number,name:string,variant:Variant)=>void;
}
export const gridSelection=writable<GridSelection>();

export function gridData(current:Variant & {name:string},exact:boolean){
  const hint=exact ? describe(current,current.name)+(current.segment?tr(' · N/A means too few notes.'):tr(' · Full scales'))
    : tr('Best tempo across all ranges and directions for full scales.');
  const rows=Array.from(scales,([name])=>({
    name,
    cells:roots.map((root,i)=>{
      if(exact && current.box && !positionsFor(name).includes(current.box))return null;
      if(exact && current.segment && current.segment.last>scalePattern(i,name,current.octaves,current.box).length)return null;
      const best=exact ? {...current,bpm:scaleBest(records,scaleId(i,name,current.octaves,current.direction,current.segment,current.box))}
        :bestVariant(records,i,name);
      const variant=exact || best.bpm ? best : {octaves:current.octaves,direction:current.direction};
      const value=best.bpm?best.bpm.toLocaleString(document.documentElement.lang):'–';
      const title=root+' · '+tr(name)+' · '+describe(variant,name)+' · '+(best.bpm?value+' BPM':tr('unplayed'));
      return {variant,value,title,record:!!best.bpm};
    })
  }));
  return {hint,rows};
}
