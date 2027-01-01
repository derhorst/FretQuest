import type {Section} from './sections.ts';
import {nextRate} from './sections.ts';

export type Boundary={start:number;name:string};
export type Part=Boundary & {end:number;group:string};
export type BarInfo={label?:string;pattern:string;repeat?:boolean};
export type Span={start:number;end:number}; // Half-open indices in performance order, including repeats.
export type Plan=Span & {rate:number;clean:number;errors:number};
export type Progress={best:Record<string,number>;learned:string[];plan?:Plan;complete?:boolean};

export function validLayout(parts:Boundary[],size:number){
  return Array.isArray(parts)&&parts.length>0&&parts.every((p,i)=>p&&typeof p.name==='string'&&p.name.trim()&&
    Number.isInteger(p.start)&&p.start<size&&(i?p.start>parts[i-1].start:p.start===0));
}

export function detectParts(bars:BarInfo[],prefix='Part'):Boundary[]{
  const marked=bars.flatMap((b,start)=>b.label?[{start,name:b.label}]:[]);
  if(marked.length){
    if(marked[0].start)marked.unshift({start:0,name:'Intro'});
    return marked;
  }
  // Prefer repeated four-bar phrases, including ones offset by a short pickup.
  // Otherwise suggest manageable chunks, without guessing verse/chorus semantics.
  const key=(start:number,size:number)=>bars.slice(start,start+size).map(b=>b.pattern).join('|');
  const phrases=new Map<string,number>();
  for(let i=0;i+4<=bars.length;i++){
    const pattern=key(i,4);
    if(!phrases.has(pattern))phrases.set(pattern,i);
  }
  const recurring=new Set<number>();
  for(let i=4;i+4<=bars.length;i++){
    const first=phrases.get(key(i,4))!;
    if(first<=i-4){recurring.add(first);recurring.add(i);}
  }
  const names=new Map<string,string>(),result:Boundary[]=[];
  for(let start=0;start<bars.length;){
    const limit=Math.min(bars.length,start+(recurring.has(start)?4:8));
    let end=start+1;
    while(end<limit&&!bars[end].repeat&&!(recurring.has(end)&&(!recurring.has(start)||end-start>=4)))end++;
    const pattern=key(start,end-start);
    if(!names.has(pattern))names.set(pattern,prefix+' '+(names.size<26?String.fromCharCode(65+names.size):names.size+1));
    result.push({start,name:names.get(pattern)!});
    start=end;
  }
  return result;
}

export function partsFor(layout:Boundary[],size:number):Part[]{
  return layout.map(({start,name},i)=>{
    const end=layout[i+1]?.start??size;
    const group=name.trim().toLowerCase().replace(/^(chorus|refrain)\s*#?\d+$/,'$1')
      .replace(/^teil ([a-z]|\d+)$/,'part $1');
    return {start,end,name,group};
  });
}
export function rangeKey(span:Span){return span.start+'-'+span.end;}
export function partStats(parts:Part[],bars:Section[],progress:Progress){
  const groups=new Map<string,{best:number;hits:number;errors:number;count:number}>();
  for(const part of parts){
    const stats=groups.get(part.group)??{best:0,hits:0,errors:0,count:0};
    stats.count++;
    stats.best=Math.max(stats.best,progress.best[rangeKey(part)]??0);
    for(const bar of bars.slice(part.start,part.end)){
      stats.hits+=bar.hits;
      stats.errors+=bar.errors;
    }
    groups.set(part.group,stats);
  }
  return parts.map(part=>{
    const {best,hits,errors,count}=groups.get(part.group)!;
    return {part,best,count,accuracy:hits+errors?Math.round(hits*100/(hits+errors)):null,
      weight:errors/(hits+errors+2),learned:progress.learned.includes(part.group)};
  });
}
export function suggest(parts:Part[],bars:Section[],progress:Progress):Span{
  const open=partStats(parts,bars,progress).filter(row=>!row.learned);
  return open.sort((a,b)=>b.weight-a.weight)[0]?.part??{start:0,end:bars.length};
}
export function begin(span:Span,rates:number[],rate=0):Plan{
  return {start:span.start,end:span.end,rate:nextRate(rate,0,rates),clean:0,errors:0};
}

/** A completed full-speed phrase has no further tempo step. */
export function nextPass(plan:Plan,clean:boolean,rates:number[]):Plan|undefined{
  const {start,end,rate}=plan;
  const pass={start,end,rate,clean:clean?plan.clean+1:0,errors:clean?0:plan.errors+1};
  if(pass.errors>=2){
    pass.rate=Math.max(...rates.filter(value=>value<rate),Math.min(...rates));
    pass.errors=0;
  }
  if(pass.clean<2)return pass;
  if(rate<1)return begin(plan,rates,nextRate(rate,2,rates));
}

export function advance(progress:Progress,plan:Plan,clean:boolean,rates:number[],parts:Part[],bars:Section[]):Progress{
  const next={...progress,plan:nextPass(plan,clean,rates),complete:false};
  if(next.plan)return next;
  const mastered=parts.filter(p=>p.start>=plan.start&&p.end<=plan.end);
  next.learned=[...new Set([...progress.learned,...mastered.map(p=>p.group)])];
  if(plan.start===0&&plan.end===bars.length)return {...next,plan:undefined,complete:true};
  if(parts.some(p=>!next.learned.includes(p.group))){
    return {...next,plan:begin(suggest(parts,bars,next),rates)};
  }
  // All individual sections are learned. Rehearse their joins in score order.
  const last=plan.start===0?parts.findIndex(p=>p.end===plan.end):-1;
  const end=parts[Math.min(parts.length-1,Math.max(1,last+1))].end;
  return {...next,plan:begin({start:0,end},rates,nextRate(.75,2,rates))};
}
