export type Section={number:number;start:number;end:number;leadTime?:number;indices:number[];hits:number;errors:number;best:number};
type Target={time?:number;barTime?:number;barEnd?:number;leadTime?:number;duration?:number;notes:readonly number[];data:{voice:{bar:{index:number}}}};
export function sections(targets:Target[],duration:number){
  const blocks:Section[]=[];
  targets.forEach((t,index)=>{
    const start=Math.max(0,t.barTime??t.time??0);
    const number=t.data.voice.bar.index+1;
    let block=blocks.at(-1);
    if(!block||block.number!==number||start<block.start||(t.barTime!==undefined&&start!==block.start)){
      if(block)block.end=Math.min(block.end,start);
      // Another instrument can keep playing for minutes after this guitar stops.
      const end=Math.min(duration,t.barEnd??duration);
      block={number,start,end,leadTime:t.leadTime,indices:[],hits:0,errors:0,best:0};blocks.push(block);
    }
    if(t.notes.length)block.indices.push(index);
  });
  return blocks.filter(x=>x.end>x.start&&x.indices.length);
}
/** When a loop wraps, its first attack follows its last, even in the final bar. */
// Keep a sounding target under "Play now" for its written duration. During
// rests and lead-ins retain the preview of the next playable attack.
export function currentIndex(targets:Pick<Target,'notes'|'time'|'duration'>[],song:number,range:{a?:number;b?:number}){
  let lo=0,hi=targets.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(targets[mid].time!<=song+.001)lo=mid+1;
    else hi=mid;
  }
  const current=targets[lo-1];
  if(current?.notes.length&&song<current.time!+(current.duration??0)
    &&current.time!>=(range.a??-Infinity)&&current.time!<(range.b??Infinity))return lo-1;
  return upcomingIndex(targets,song,range);
}
export function upcomingIndex(targets:Pick<Target,'notes'|'time'>[],song:number,range:{a?:number;b?:number}){
  const {a,b}=range;
  if(a===undefined||b===undefined)return targets.findIndex(t=>t.notes.length&&t.time!>=song-.05);
  const inside=(t:Pick<Target,'notes'|'time'>)=>t.notes.length&&t.time!>=a&&t.time!<b;
  const index=targets.findIndex(t=>inside(t)&&t.time!>=song-.05);
  return index>=0?index:targets.findIndex(inside);
}
export function toughest(blocks:Section[]){
  const weight=(s:Section)=>s.errors/(s.errors+s.hits+2);
  return blocks.filter(s=>s.errors).sort((a,b)=>weight(b)-weight(a)||b.errors-a.errors).slice(0,3);
}
export function nextRate(rate:number,passes:number,options:number[]){
  const rates=options.filter(n=>n>0&&n<=1).sort((a,b)=>a-b);
  if(!rate)return rates.reduce((a,b)=>Math.abs(a-.6)<=Math.abs(b-.6)?a:b,1);
  return passes>=2?(rates.find(n=>n>rate+.001)??rate):rate;
}
