import {tr} from '../i18n/i18n.ts';
import type {Editor} from './editor.ts';
import type {TimeMap} from './sync.ts';

// A written bar may have several distinct starts in the recording.
export function passes(order:number[]){
  const groups=new Map<number,number[]>();
  order.forEach((bar,i)=>{
    const entries=groups.get(bar)??[];
    entries.push(i);
    groups.set(bar,entries);
  });
  return groups;
}

export function markerTime(map:TimeMap,index:number,seconds:number){
  let low=0, high=map.duration;
  for(const a of map.anchors){
    if(a.confidence!==undefined) continue;
    if(a.bar<index) low=a.seconds+.001;
    if(a.bar>index){high=a.seconds-.001;break;}
  }
  return Math.max(low,Math.min(high,Math.round(seconds*1000)/1000));
}

const secondsPerPixel=.005;

// Reserve room for adjacent handles, even after a responsive reflow.
export function scoreOffset(seconds:number,origin:number,left:number,right:number){
  return Math.max(-left,Math.min(right,(seconds-origin)/secondsPerPixel));
}

type Bounds={x:number;y:number;w:number;h:number};
const stamp=(time:number)=>{
  const ms=Math.round(Math.abs(time)*1000);
  return (time<0?'−':'')+Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
};

export class ScoreMarkers {
  private layer=document.getElementById('barMarkers')!;
  private toggle=document.getElementById('editBars')!;
  private enabled=false;
  private selected=new Map<number,number>();
  private source?:TimeMap;
  private editor:Editor;
  private order:()=>number[];
  private bounds:(index:number)=>Bounds|undefined;

  constructor(editor:Editor,order:()=>number[],bounds:(index:number)=>Bounds|undefined){
    this.editor=editor;
    this.order=order;
    this.bounds=bounds;
    this.toggle.onclick=()=>{
      this.enabled=!this.enabled;
      this.refresh();
    };
  }

  refresh(){
    const {map,canEditScore}=this.editor;
    if(map!==this.source){
      this.source=map??undefined;
      this.selected.clear();
      this.enabled=false;
    }
    const show=this.enabled&&canEditScore;
    document.getElementById('barTools')!.hidden=!canEditScore;
    document.getElementById('barHelp')!.hidden=!show;
    document.getElementById('marks')!.hidden=show;
    this.toggle.textContent=show?tr('Done'):tr('Edit bars');
    this.toggle.setAttribute('aria-pressed',String(show));
    this.layer.hidden=!show;
    const focus=(document.activeElement as HTMLElement)?.dataset.marker;
    this.layer.replaceChildren();
    if(!show||!map)return;
    const order=this.order();
    const anchors=new Map(map.anchors.map(a=>[a.bar,a]));
    let prior:{group:HTMLElement;x:number;y:number}|undefined;
    for(const [bar,indices] of passes(order)){
      const rect=this.bounds(bar);
      if(!rect)continue;
      const pass=this.selected.get(bar)??0;
      const index=indices[pass]??indices[0];
      if(!map.bars[index])continue;
      const group=document.createElement('div');
      group.className='scoreBar';
      const anchor=anchors.get(index);
      const start=map.media(map.bars[index].time);
      const origin=anchor?.scoreOrigin??start;
      const previous=bar>0?this.bounds(bar-1):undefined;
      const left=previous && Math.abs(previous.y-rect.y)<1 ? Math.max(0,previous.w/2-14) : Math.max(0,rect.x-2);
      const right=Math.max(0,rect.w/2-14);
      const offset=(seconds:number)=>scoreOffset(seconds,origin,left,right);
      const shift=offset(start);
      group.style.left=(rect.x+shift)+'px';
      group.style.top=(rect.y+rect.h+2)+'px';
      group.style.width=Math.max(26,rect.w-shift-3)+'px';
      if(prior && Math.abs(prior.y-rect.y)<1){
        prior.group.style.width=Math.max(26,rect.x+shift-prior.x-3)+'px';
      }
      prior={group,x:rect.x+shift,y:rect.y};
      const confidence=anchor?.confidence;
      group.dataset.kind=!anchors.has(index)?'grid':confidence===undefined?'fixed':
        confidence>=.68?'good':confidence>=.45?'uncertain':'review';
      const handle=this.handle(map,index,bar+1,offset);
      group.append(handle);
      if(indices.length>1){
        const cycle=document.createElement('button');
        cycle.textContent='↻'+(pass+1);
        cycle.title=tr('Switch repeat pass');
        cycle.onclick=()=>{
          this.selected.set(bar,(pass+1)%indices.length);
          this.refresh();
        };
        group.append(cycle);
      }
      this.layer.append(group);
      if(focus===String(index))handle.focus({preventScroll:true});
    }
  }

  private handle(map:TimeMap,index:number,number:number,offset:(seconds:number)=>number){
    const button=document.createElement('button');
    button.dataset.marker=String(index);
    const bar=map.bars[index];
    const start=map.media(bar.time);
    button.title=bar.label+' · '+stamp(start);
    button.setAttribute('aria-label',button.title);
    const label=document.createElement('b');
    label.textContent=String(number);
    const time=document.createElement('span');
    time.textContent=stamp(start);
    button.append(label,time);
    let drag:{id:number;x:number;fine:boolean;moved:boolean}|undefined;
    const commit=(seconds:number)=>{
      if(map!==this.editor.map || !button.isConnected)return;
      this.editor.moveScoreBar(index,markerTime(map,index,seconds));
    };
    button.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      commit(start+(e.key==='ArrowRight'?1:-1)*(e.shiftKey ? .001 : .01));
    };
    button.onclick=e=>{
      if(e.detail===0)this.editor.selectScoreBar(index,true);
    };
    button.onpointerdown=e=>{
      if(e.button!==0||drag||!e.isPrimary)return;
      button.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,fine:e.shiftKey,moved:false};
    };
    const position=(x:number)=>start+(x-drag!.x)*(drag!.fine ? .001 : secondsPerPixel);
    button.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x;
      if(!drag.moved){
        if(Math.abs(dx)<3)return;
        drag.moved=true;
        this.editor.audio.pause();
        this.editor.selectScoreBar(index);
      }
      const seconds=markerTime(map,index,position(e.clientX));
      const delta=Math.round((seconds-start)*1000);
      button.classList.add('moving');
      button.style.transform='translateX('+(offset(seconds)-offset(start))+'px)';
      time.textContent=stamp(seconds)+'  '+(delta>0?'+':'')+delta+' ms';
    };
    const clear=()=>{
      drag=undefined;
      button.classList.remove('moving');
      button.style.transform='';
      time.textContent=stamp(start);
    };
    button.onpointercancel=button.onlostpointercapture=clear;
    button.onpointerup=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const seconds=position(e.clientX);
      const moved=drag.moved;
      clear();
      if(moved)commit(seconds);
      else this.editor.selectScoreBar(index,true);
    };
    return button;
  }
}
