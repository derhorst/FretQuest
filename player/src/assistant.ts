import {tr} from './i18n.ts';
import {records} from './shared.ts';
import {localTemplates,project,scoreTemplate,type Template} from './guide.ts';
import {TimeMap,type Anchor} from './sync.ts';

const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const format=(t:number)=>t.toFixed(2).replace('.',',')+' s';

export class VideoGuide {
  private templates:Template[]=[];
  private draft:Anchor[]=[];
  private initial=0;
  private map?:TimeMap;
  private source=byId<HTMLSelectElement>('guideSource');
  private later=byId<HTMLSelectElement>('guideBar');
  private apply=byId<HTMLButtonElement>('guideApply');
  private jump=byId<HTMLButtonElement>('guideJump');

  constructor(now:()=>number,seek:(s:number)=>void,accept:(template:Template,anchors:Anchor[])=>void){
    this.source.onchange=()=>this.preview();
    this.later.onchange=()=>this.preview();
    byId('guideFirst').onclick=()=>this.capture(0,now());
    byId('guideLater').onclick=()=>this.capture(this.later.selectedIndex+1,now());
    byId('guideCancel').onclick=()=>{
      this.source.selectedIndex=this.initial;
      this.reset();
    };
    this.jump.onclick=()=>{
      const proposal=this.preview();
      if(proposal) seek(proposal.positions[this.later.selectedIndex+1]);
    };
    this.apply.onclick=()=>{
      const proposal=this.preview();
      if(proposal && !this.apply.disabled){
        this.initial=this.source.selectedIndex;
        accept(this.template(),proposal.anchors);
      }
    };
  }

  open(map:TimeMap,scoreId:string,active?:Template){
    this.map=map;
    this.templates=[scoreTemplate(map.bars)];
    try { this.templates.push(...localTemplates(records,scoreId,map.bars)); }
    catch { /* The score template works without storage. */ }
    this.initial=0;
    if(active?.local){
      const index=this.templates.findIndex(t=>t.local && t.name===active.name &&
        t.times.every((time,i)=>time===active.times[i]));
      this.initial=index<0 ? this.templates.push(active)-1 : index;
    }
    this.source.replaceChildren(...this.templates.map(t=>new Option(t.name)));
    this.source.selectedIndex=this.initial;
    this.later.replaceChildren(...map.bars.slice(1).map(b=>new Option(b.label)));
    this.later.selectedIndex=Math.max(0,Math.floor((map.bars.length-1)*.75)-1);
    byId('guideSummary').textContent=(map.bars.length-1)+tr(' Takte · Guitar Pro ')+
      format(map.bars[map.bars.length-1].time)+' · Video '+format(map.duration);
    byId('guideLibrary').textContent=this.templates.length===1
      ? tr('Keine gespeicherte Aufnahme gefunden. Öffne zuerst eine lokale Aufnahme mit derselben Tabulatur und warte auf die automatische Speicherung.')
      : tr('Lokale Marken passen am besten zur gleichen Aufnahme. Bei einem anderen Vorspann den ersten Schlag bestätigen.');
    byId<HTMLDetailsElement>('guide').open=!map.anchors.length;
    this.reset();
  }

  reset(){
    if(!this.map) return;
    this.draft=this.map.anchors.filter(a=>a.confidence===undefined);
    this.preview();
  }
  private template(){return this.templates[this.source.selectedIndex];}

  private capture(bar:number,seconds:number){
    const map=this.map!;
    const temp=new TimeMap(map.bars,map.duration);
    temp.restore(this.draft);
    if(!temp.pin(bar,seconds)){
      byId('guidePreview').textContent=tr('Die Position muss zwischen den benachbarten bestätigten Marken liegen.');
      this.apply.disabled=true;
      return;
    }
    this.draft=temp.anchors;
    this.preview();
  }

  private preview():ReturnType<typeof project>|undefined{
    const map=this.map!;
    const target=this.later.selectedIndex+1;
    this.apply.disabled=this.jump.disabled=true;
    try {
      const proposal=project(this.template(),map,this.draft);
      const positions=proposal.positions;
      const outside=positions.length-proposal.anchors.length;
      const label=(index:number)=>map.bars[index].label+' '+format(positions[index])+
        (this.draft.some(a=>a.bar===index)?' ✓':'');
      const items=new Set([0,target,positions.length-1]);
      const pending=this.draft.filter(a=>!map.anchors.some(b=>b.confidence===undefined &&
        a.bar===b.bar && a.seconds===b.seconds));
      byId('guidePreview').textContent=tr('Vorschau · ')+[...items].map(label).join(' · ')+
        (outside?' · '+outside+tr(' Marken außerhalb des Videos werden ausgelassen.'):'')+
        (pending.length?tr(' · Neu bestätigt für ')+pending.map(a=>map.bars[a.bar].label).join(', '):'')+
        (proposal.anchors.length<2?tr(' · Bitte zwei Positionen im Video bestätigen.'):'');
      this.jump.disabled=positions[target]<0 || positions[target]>map.duration;
      this.apply.disabled=proposal.anchors.length<2;
      return proposal;
    } catch {
      byId('guidePreview').textContent=tr('Vorlage nicht verwendbar. Bitte eine andere wählen.');
    }
  }
}
