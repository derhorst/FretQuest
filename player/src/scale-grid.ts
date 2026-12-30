import {tr} from './i18n.ts';
import {records} from './shared.ts';
import { bestVariant, roots, scaleBest, scaleId, scales, type Segment } from './scales.ts';

export type Variant = {octaves:number;direction:string;segment?:Segment};
const arrows:Record<string,string>={both:'↕',up:'↑',down:'↓'};

function describe(v:Variant){
  const part=v.segment;
  return v.octaves+tr(' Okt. ')+arrows[v.direction]+(part?tr(' · Stufen ')+part.first+'–'+part.last+' · '+part.passes+'×':'');
}

export function renderGrid(container:HTMLElement, current:Variant, exact:boolean,
  start:(root:number,name:string,variant:Variant)=>void){
  const table=document.createElement('table');
  const head=table.createTHead().insertRow();
  for(const label of [tr('Tonleiter'),...roots]){
    const th=document.createElement('th');
    th.scope='col';
    th.textContent=label;
    head.append(th);
  }
  const body=table.createTBody();
  for(const [name,steps] of scales){
    const row=body.insertRow();
    const th=document.createElement('th');
    th.scope='row';
    th.textContent=tr(name);
    row.append(th);
    roots.forEach((root,i)=>{
      const cell=row.insertCell();
      if(exact && current.segment && current.segment.last>steps.length*current.octaves+1){
        cell.textContent=tr('n. v.');
        cell.title=tr('Zu wenige Stufen für dieses Teilstück');
        return;
      }
      const best=exact ? { ...current,bpm:scaleBest(records,scaleId(i,name,current.octaves,current.direction,current.segment)) }
        : bestVariant(records,i,name);
      const variant=exact || best.bpm ? best : {...current,segment:undefined};
      const button=document.createElement('button');
      button.textContent=best.bpm ? best.bpm.toLocaleString(document.documentElement.lang) : '–';
      if(best.bpm) button.className='record';
      button.title=roots[i]+' · '+tr(name)+' · '+describe(variant)+' · '+(best.bpm?button.textContent+' BPM':tr('offen'));
      button.setAttribute('aria-label',button.title+tr(' · Übung starten'));
      button.onclick=()=>start(i,name,variant);
      cell.append(button);
    });
  }
  container.replaceChildren(table);
  return exact ? describe(current)+(current.segment?tr(' · n. v. bedeutet zu wenige Stufen.'):tr(' · Vollständige Tonleitern'))
    : tr('Bestwert aller Umfänge und Richtungen für vollständige Tonleitern. Teilstücke zählen separat.');
}
