import {isHash} from './community-wire.ts';
import {validFeedback,type Feedback} from './community-rating.ts';

export const maxTabUrl=1024;
export type TabSource=Feedback & {scoreId:string;tabUrl:string;related?:boolean};

// These are user-submitted links. Neither the browser nor the Worker fetches
// the destination. Show the real hostname and reject private-looking links.
export function tabSource(value:unknown){
  if(typeof value!=='string'||value.length>maxTabUrl||!/^https:\/\//i.test(value)||
    /[\s\\\x00-\x1f\x7f]/.test(value))return;
  try{
    const url=new URL(value);
    const host=url.hostname;
    if(url.protocol!=='https:'||url.port||url.username||url.password||url.href.length>maxTabUrl||
      !/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host)||
      /(?:^|\.)(?:localhost|local|internal|home|lan|arpa|onion|invalid)$/.test(host))return;
    let privateLink=false;
    url.searchParams.forEach((_,name)=>{
      if(/token|password|signature|secret|api[_-]?key|^(?:auth|code|sig|key|session)$/i.test(name))privateLink=true;
    });
    if(!privateLink&&!/token=|password=|secret=/i.test(url.hash))return url.href;
  }catch{ /* Invalid user input. */ }
}

export function readTabSources(rows:unknown):TabSource[]{
  if(!Array.isArray(rows)||rows.length>10)return [];
  return rows.flatMap(row=>{
    const tabUrl=tabSource(row?.tabUrl);
    if(!tabUrl||!isHash(row.scoreId)||!validFeedback(row)||row.standing==='low')return [];
    return [{scoreId:row.scoreId,tabUrl,up:row.up,down:row.down,standing:row.standing,
      ...(row.related===true?{related:true}:{})}];
  });
}
