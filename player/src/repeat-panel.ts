import {tr} from './i18n.ts';
import {restoreChoice,detectSections, makePracticeVersion, type PracticeVersion} from './repeat.ts';
import type {TimeMap} from './sync.ts';
import type {EventNote} from './align.ts';

const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const manual=get<HTMLInputElement>('repeatManual');
const first=get<HTMLSelectElement>('repeatFirst');
const last=get<HTMLSelectElement>('repeatLast');
const missing=get<HTMLInputElement>('repeatMissing');
const apply=get<HTMLButtonElement>('repeatApply');
const text=get('repeatInfo');
const panel=get<HTMLDetailsElement>('repeatPanel');

export class RepeatPanel {
  private suggestion?:PracticeVersion;
  private plan?:PracticeVersion;
  private map?:TimeMap;

  constructor(enable:(plan:PracticeVersion)=>void,disable:()=>void,preview:()=>void,keep:()=>void){
    for(const input of [manual,first,last,missing]) input.oninput=()=>this.refresh();
    apply.onclick=()=>{if(this.plan) enable(this.plan);};
    get('keepOriginal').onclick=()=>{keep(); panel.open=false;};
    get('repeatOff').onclick=disable;
    get('repeatPreview').onclick=preview;
  }

  update(map:TimeMap,events:EventNote[]){
    if(this.map!==map){
      this.map=map;
      manual.checked=false;
      for(const select of [first,last]) select.replaceChildren(...map.bars.slice(0,-1).map(b=>new Option(b.label)));
      first.selectedIndex=0;
      last.selectedIndex=Math.min(3,last.options.length-1);
      missing.value='1';
    }
    const sections=detectSections(map,events);
    this.suggestion=undefined;
    if(sections.length){
      try {this.suggestion=makePracticeVersion(map,sections);} catch { /* allow manual setup */ }
    }
    if(this.suggestion && !manual.checked){
      const section=sections[0];
      first.selectedIndex=section.first;
      last.selectedIndex=section.end-1;
      missing.value=String(section.missing);
    }
    panel.open=!!this.suggestion || manual.checked;
    this.refresh();
  }

  restore(value:string|null){
    if (!this.map) return;
    if(value==='original') panel.open=false;
    const plan=restoreChoice(value,this.map,this.suggestion);
    if(plan && plan!==this.suggestion){
      const section=plan.sections[0];
      manual.checked=true;
      first.selectedIndex=section.first;
      last.selectedIndex=section.end-1;
      missing.value=String(section.missing);
      this.refresh();
    }
    return plan;
  }

  private refresh(){
    const map=this.map;
    if(!map) return;
    get('repeatRange').hidden=!manual.checked;
    const offer=!!this.suggestion && !manual.checked;
    get('keepOriginal').hidden=!offer;
    panel.classList.toggle('suggested',offer);
    panel.querySelector('summary')!.textContent=offer?tr('Fehlende Wiederholung erkannt'):tr('Fehlende Wiederholungen ergänzen');
    apply.textContent=offer?tr('Wiederholungen ergänzen'):tr('Übungsfassung aktivieren');
    this.plan=undefined;
    apply.disabled=true;
    try {
      this.plan=manual.checked ? makePracticeVersion(map,[{
        first:first.selectedIndex,end:last.selectedIndex+1,missing:missing.valueAsNumber
      }]) : this.suggestion;
      if(!this.plan){
        text.textContent=tr('Kein eindeutiger Vorschlag. Für eine kürzere Aufnahme kannst du den Abschnitt selbst festlegen.');
        return;
      }
      const description=this.plan.sections.map(s=>map.bars[s.first].label+tr(' bis ')+map.bars[s.end-1].label+
        ' · '+s.missing+(s.missing===1?tr(' zusätzlicher Takt'):tr(' zusätzliche Takte'))).join(' / ');
      const duration=(this.plan.map.duration-map.duration).toFixed(2).replace('.',',');
      text.textContent=description+' · +'+duration+' s';
      apply.disabled=false;
    } catch(e){text.textContent=(e as Error).message;}
  }

  state(mode:'idle'|'busy'|'active',message=''){
    document.body.classList.toggle('practiceRepeat',mode!=='idle');
    get('repeatSetup').hidden=mode!=='idle';
    get('repeatRunning').hidden=mode!=='active';
    get('repeatMessage').textContent=message;
    if(mode!=='idle') panel.querySelector('summary')!.textContent=tr('Übungsfassung');
    else if(this.map) this.refresh();
    if(mode!=='idle' || message) panel.open=true;
  }
}
