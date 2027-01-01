import {read,save} from './storage.ts';
import type {Report} from '../playback/song-analysis.ts';
import type {Span} from '../playback/song-parts.ts';
import {parsePairs,type ChordPair} from '../drills/chord-round.ts';

type Review=Span & {href:string;track:number;first:number;last:number;errors:number;pair?:ChordPair};
const key='songReviews';
export function updateReviews(list:Review[],href:string,track:number,report:Report,covered:Set<number>,numbers:number[]){
  const keep=list.filter(r=>r.href!==href||r.track!==track||
    !numbers.slice(r.start,r.end).every((_,i)=>covered.has(r.start+i)));
  const recent=report.passages.map(p=>{
    const change=report.changes.find(c=>c.firstError!==undefined&&c.firstError>=p.start&&c.firstError<p.end&&
      parsePairs(c.from+','+c.to).length);
    const pair:ChordPair|undefined=change?[change.from,change.to]:undefined;
    return {...p,href,track,first:numbers[p.start],last:numbers[p.end-1],pair};
  });
  return [...recent,...keep.filter(r=>r.href!==href||r.track!==track||
    !recent.some(p=>r.end>p.start&&r.start<p.end))].slice(0,20);
}
export function rememberReview(href:string,track:number,report:Report,covered:Set<number>,numbers:number[]){
  save(key,updateReviews(read<Review[]>(key,[]),href,track,report,covered,numbers));
}
export function songReview(songs:{href:string;title:string}[]){
  for(const item of read<Review[]>(key,[])){
    const song=songs.find(s=>s.href===item.href);
    if(!song)continue;
    return {title:song.title,pair:item.pair,bars:item.first+(item.start+1===item.end?'':'–'+item.last),
      href:song.href+'&review='+[item.track,item.start,item.end,item.first,item.last].join('-')};
  }
}
export function reviewSpan(query:string|null,track:number,numbers:number[]):Span|undefined{
  if(!query||!/^\d+(-\d+){4}$/.test(query))return;
  const [id,start,end,first,last]=query.split('-').map(Number);
  if(id===track&&start<end&&numbers[start]===first&&numbers[end-1]===last)return {start,end};
}
