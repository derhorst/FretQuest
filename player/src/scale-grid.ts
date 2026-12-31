import {tr} from './i18n.ts';
import {writable} from 'svelte/store';
import {records} from './shared.ts';
import { bestVariant, roots, scaleBest, scaleId, scales, type Segment } from './scales.ts';

export type Variant = {octaves:number;direction:string;segment?:Segment};
const arrows:Record<string,string>={both:'↕',up:'↑',down:'↓'};

function describe(v:Variant){
  const part=v.segment;
  return v.octaves+tr(' oct. ')+arrows[v.direction]+(part?tr(' · degrees ')+part.first+'–'+part.last+' · '+part.passes+'×':'');
}

export interface GridSelection {
  current:Variant;
  start:(root:number,name:string,variant:Variant)=>void;
}
export const gridSelection=writable<GridSelection>();

export function gridData(current:Variant,exact:boolean){
  const hint=exact ? describe(current)+(current.segment?tr(' · N/A means too few notes.'):tr(' · Full scales'))
    : tr('Best tempo across all ranges and directions for full scales.');
  const rows=Array.from(scales,([name,steps])=>({
    name,
    cells:roots.map((root,i)=>{
      if(exact && current.segment && current.segment.last>steps.length*current.octaves+1)return null;
      const best=exact ? {...current,bpm:scaleBest(records,scaleId(i,name,current.octaves,current.direction,current.segment))}
        :bestVariant(records,i,name);
      const variant=exact || best.bpm ? best : {...current,segment:undefined};
      const value=best.bpm?best.bpm.toLocaleString(document.documentElement.lang):'–';
      const title=root+' · '+tr(name)+' · '+describe(variant)+' · '+(best.bpm?value+' BPM':tr('unplayed'));
      return {variant,value,title,record:!!best.bpm};
    })
  }));
  return {hint,rows};
}
