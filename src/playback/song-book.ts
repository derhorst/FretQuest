import type {Section} from './sections.ts';
import {advance,begin,detectParts,nextPass,partsFor,rangeKey,suggest,validLayout,
  type BarInfo,type Boundary,type Part,type Plan,type Progress,type Span} from './song-parts.ts';
import {analyse,type Attempt,type Report} from './song-analysis.ts';
import {read,save} from '../progress/storage.ts';
import {rememberReview} from '../progress/song-review.ts';

type Saved={layout?:Boundary[];progress:Progress;report?:Report};
export type SongLoop=Plan & {kind:'loop'|'coach'|'review';lead:boolean};
export type SongInfo={id:string;scoreId?:string;track:number;tempo:number;duration:number;bars:Section[];info:BarInfo[];prefix:string};

export class SongBook {
  song:SongInfo;
  key:string;
  parts:Part[];
  automatic:Boundary[];
  saved:Saved;
  unsaved=false;
  private attempts=new Map<number,Attempt>();
  private extras=0;
  private positions=new Map<number,number>();

  constructor(song:SongInfo){
    this.song=song;
    // A changed playback order invalidates old indices, a tempo/marker edit does not.
    const order=song.bars.map(b=>b.number).join(',');
    this.key='parts.'+song.id+'.'+song.track+'.'+order;
    this.automatic=detectParts(song.info,song.prefix);
    const saved=read<Saved|null>(this.key,null);
    this.saved=saved?.progress?.best&&Array.isArray(saved.progress.learned)?saved:{progress:{best:{},learned:[]}};
    const layout=this.saved.layout;
    this.parts=partsFor(layout&&validLayout(layout,song.bars.length)?layout:this.automatic,song.bars.length);
    song.bars.forEach((b,i)=>b.indices.forEach(index=>this.positions.set(index,i)));
  }
  save(){
    this.unsaved=!save(this.key,this.saved);
  }
  edit(layout?:Boundary[]){
    if(layout&&!validLayout(layout,this.song.bars.length))return;
    const parts=partsFor(layout??this.automatic,this.song.bars.length);
    const prior=this.saved.progress;
    // Retain achievements on unchanged ranges even when they are renamed.
    const known=new Set(this.parts.filter(p=>prior.learned.includes(p.group)).map(rangeKey));
    const learned=parts.filter(p=>known.has(rangeKey(p))).map(p=>p.group);
    const same=parts.length===this.parts.length&&parts.every((p,i)=>p.start===this.parts[i].start);
    this.saved={...this.saved,layout,progress:{...(same?prior:{best:prior.best}),learned}};
    this.parts=parts;
    this.save();
  }
  recommend(bars:Section[],rates:number[],span?:Span){
    const {plan}=this.saved.progress;
    if(!span&&plan&&plan.start>=0&&plan.end<=bars.length&&plan.start<plan.end&&rates.includes(plan.rate))return plan;
    return begin(span??suggest(this.parts,bars,this.saved.progress),rates);
  }
  clear(){
    this.attempts.clear();
    this.extras=0;
  }
  position(index:number){return this.positions.get(index);}
  record(index:number,attempt:Omit<Attempt,'bar'>){
    const bar=this.position(index);
    if(bar!==undefined)this.attempts.set(index,{...attempt,bar});
  }
  extra(){this.extras++;}
  liveStats(){
    const stats={onTime:0,early:0,late:0,wrong:0,missed:0,extra:this.extras,meanOffset:0};
    for(const a of this.attempts.values()){
      stats[a.result]++;
      stats.meanOffset+=a.offset??0;
    }
    stats.meanOffset/=Math.max(1,stats.onTime+stats.early+stats.late);
    return stats;
  }
  finish(bars:Section[],href:string|undefined,rate:number,rates:number[],loop?:SongLoop){
    const played=[...this.attempts].sort(([a],[b])=>a-b).map(([,a])=>a);
    if(!played.length){this.clear();return;}
    const report=analyse(played,this.extras);
    this.saved.report=report;
    const covered=new Set<number>(),clean=new Set<number>();
    bars.forEach((bar,i)=>{
      if(!bar.indices.every(index=>this.attempts.has(index)))return;
      covered.add(i);
      if(bar.indices.every(index=>this.attempts.get(index)?.result==='onTime'))clean.add(i);
    });
    this.clear();
    if(href)rememberReview(href,this.song.track,report,covered,bars.map(b=>b.number));
    const progress=this.saved.progress;
    // Wait mode has no tempo. A partial seek or an unclear input never earns a clean pass.
    if(rate&&!report.extras){
      for(const part of this.parts){
        if(!bars.slice(part.start,part.end).every((_,i)=>clean.has(part.start+i)))continue;
        const id=rangeKey(part);
        progress.best[id]=Math.max(progress.best[id]??0,Math.round(rate*100));
      }
    }
    const complete=loop&&bars.slice(loop.start,loop.end).every((_,i)=>covered.has(i+loop.start));
    const perfect=!!complete&&!report.extras&&report.counts.onTime===report.total;
    // Review loops stop at their own goal and leave the longer plan intact.
    let plan:Plan|undefined=loop;
    if(complete&&loop?.kind==='coach'){
      this.saved.progress=advance(progress,loop,perfect,rates,this.parts,bars);
      plan=this.saved.progress.plan;
    }else if(complete&&loop?.kind==='review'){
      plan=nextPass(loop,perfect,rates);
    }
    this.save();
    return {report,perfect,complete,plan};
  }
}
