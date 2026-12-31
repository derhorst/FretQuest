import {writable} from 'svelte/store';
import {tr} from '../i18n/i18n.ts';
import {records} from '../progress/shared.ts';
import {localTemplates,project,scoreTemplate,type Template} from './guide.ts';
import {TimeMap,type Anchor} from './sync.ts';

const format=(t:number)=>t.toFixed(2).replace('.',',')+' s';
interface GuideSetup {
  map:TimeMap;
  templates:Template[];
  initial:number;
  now:()=>number;
  seek:(seconds:number)=>void;
  accept:(template:Template,anchors:Anchor[])=>void;
}

export const guideSetup=writable<GuideSetup>();
export const guideDraft=writable<Anchor[]>([]);

export class VideoGuide {
  private setup?:GuideSetup;
  private callbacks:Pick<GuideSetup,'now'|'seek'|'accept'>;

  constructor(now:GuideSetup['now'],seek:GuideSetup['seek'],accept:GuideSetup['accept']){
    this.callbacks={now,seek,accept};
  }
  open(map:TimeMap,scoreId:string,active?:Template){
    const templates=[scoreTemplate(map.bars)];
    try{templates.push(...localTemplates(records,scoreId,map.bars));}
    catch{ /* The score template works without storage. */ }
    let initial=0;
    if(active?.local){
      const index=templates.findIndex(t=>t.local && t.name===active.name &&
        t.times.every((time,i)=>time===active.times[i]));
      initial=index<0?templates.push(active)-1:index;
    }
    this.setup={map,templates,initial,...this.callbacks};
    guideSetup.set(this.setup);
    this.reset();
  }
  reset(){
    if(this.setup)guideDraft.set(this.setup.map.anchors.filter(a=>a.confidence===undefined));
  }
}

export function videoSummary(map:TimeMap){
  return (map.bars.length-1)+tr(' Bars · Guitar Pro ')+format(map.bars.at(-1)!.time)+' · Video '+format(map.duration);
}

export function previewGuide(map:TimeMap,template:Template,draft:Anchor[],target:number){
  try{
    const proposal=project(template,map,draft);
    const positions=proposal.positions;
    const outside=positions.length-proposal.anchors.length;
    const label=(index:number)=>map.bars[index].label+' '+format(positions[index])+
      (draft.some(a=>a.bar===index)?' ✓':'');
    const pending=draft.filter(a=>!map.anchors.some(b=>b.confidence===undefined &&
      a.bar===b.bar && a.seconds===b.seconds));
    const text=tr('Preview · ')+[...new Set([0,target,positions.length-1])].map(label).join(' · ')+
      (outside?' · '+outside+tr(' Markers outside the video will be skipped.'):'')+
      (pending.length?tr(' · Newly confirmed for ')+pending.map(a=>map.bars[a.bar].label).join(', '):'')+
      (proposal.anchors.length<2?tr(' · Please confirm two positions in the video.'):'');
    const time=positions[target];
    return {text,time:time>=0&&time<=map.duration?time:undefined,
      anchors:proposal.anchors.length>=2?proposal.anchors:undefined};
  }catch{return {text:tr('Unusable template. Please choose another one.')};}
}
