import {writable} from 'svelte/store';
import {tr} from '../i18n/i18n.ts';
import {restoreChoice,detectSections,makePracticeVersion,type PracticeVersion} from './repeat.ts';
import type {TimeMap} from './sync.ts';
import type {EventNote} from './align.ts';

type Mode='idle'|'busy'|'active';
interface Range {first:number;end:number;missing:number}
interface Setup {
  map:TimeMap;
  suggestion?:PracticeVersion;
  restored?:Range;
  keep?:boolean;
  actions:RepeatPanel;
}

export const repeatSetup=writable<Setup>();
export const repeatStatus=writable<{mode:Mode;message:string}>({mode:'idle',message:''});
export const analyzing=writable(false);

export function repeatPreview(setup:Setup,range?:Range){
  const {map,suggestion}=setup;
  try {
    const plan=range?makePracticeVersion(map,[range]):suggestion;
    if(!plan)return {text:tr('No clear suggestion. If the recording is shorter, you can select the section yourself.')};
    const description=plan.sections.map(s=>map.bars[s.first].label+tr(' to ')+map.bars[s.end-1].label+
      ' · '+s.missing+(s.missing===1?tr(' extra bar'):tr(' extra bars'))).join(' / ');
    const duration=(plan.map.duration-map.duration).toFixed(2).replace('.',',');
    return {plan,text:description+' · +'+duration+' s'};
  }catch(error){return {text:(error as Error).message};}
}

export class RepeatPanel {
  private setup?:Setup;
  readonly enable:(plan:PracticeVersion)=>void;
  readonly disable:()=>void;
  readonly preview:()=>void;
  readonly keep:()=>void;

  constructor(enable:RepeatPanel['enable'],disable:()=>void,preview:()=>void,keep:()=>void){
    this.enable=enable;
    this.disable=disable;
    this.preview=preview;
    this.keep=keep;
  }

  update(map:TimeMap,events:EventNote[]){
    const sections=detectSections(map,events);
    let suggestion:PracticeVersion|undefined;
    if(sections.length){
      try {suggestion=makePracticeVersion(map,sections);} catch { /* Allow manual setup. */ }
    }
    this.setup={map,suggestion,actions:this};
    repeatSetup.set(this.setup);
  }

  restore(value:string|null){
    if(!this.setup)return;
    const {map,suggestion}=this.setup;
    const plan=restoreChoice(value,map,suggestion);
    repeatSetup.set({...this.setup,keep:value==='original',restored:plan!==suggestion?plan?.sections[0]:undefined});
    return plan;
  }

  state(mode:Mode,message=''){
    repeatStatus.set({mode,message});
  }
}
