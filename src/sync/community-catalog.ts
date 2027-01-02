import {isHash,pair,validDuration,validId} from './community-wire.ts';
import {validFeedback,type Feedback} from './community-rating.ts';
import {validScore,type SharedScore} from './score-wire.ts';
import {tabSource,type TabSource} from './tab-source.ts';
import {relatedVideos,videoId} from './video-id.ts';

export const catalogSize=15;
export const queryLimit=160;
export type Listing={title:string;artist:string};
export type Fingerprint={contentId:string;gridId:string;track:number};
export function validPrint(p:Fingerprint){
  return !!p&&isHash(p.contentId)&&isHash(p.gridId)&&Number.isInteger(p.track)&&p.track>=0&&p.track<1024&&
    Object.keys(p).length===3;
}
export function scoreMatch(item:CatalogSong,id:string,print?:Fingerprint){
  if(item.scoreId===id)return 'exact';
  if(!print||!item.print||item.print.gridId!==print.gridId)return 'different';
  return item.print.contentId===print.contentId?'musical':'grid';
}
export type CatalogSong=Feedback & {
  id:string;scoreId:string;recordingId:string;duration:number;print?:Fingerprint;listing?:Listing;
  tabUrl?:string|null;videoIds?:string[];shared?:SharedScore;
};
export type CatalogPage={items:CatalogSong[];more:boolean;scores?:SharedScore[]};

export function publicName(value:unknown):Listing|undefined{
  if(!value||typeof value!=='object'||Object.keys(value).some(k=>k!=='title'&&k!=='artist'))return;
  const {title,artist=''}=value as Listing;
  if(![title,artist].every(s=>typeof s==='string'&&s.length<=200&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s)))return;
  if(title.trim())return {title:title.trim(),artist:artist.trim()};
}

export function searchText(value:string){
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/ß/g,'ss')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

// A copied URL can contain private tracking or sign-in parameters. Only
// search for the public page path or the extracted YouTube video ID.
export function catalogQuery(query:string){
  const text=query.trim();
  if(!/^https?:\/\//i.test(text))return text;
  try{
    const url=new URL(text);
    return videoId(text)??(url.hostname+url.pathname);
  }catch{return '';}
}

export function terms(query:string){
  return [...new Set(searchText(catalogQuery(query)).split(' ').filter(Boolean))];
}

// Only use a public URL for the display fallback. It is never saved as the title.
export function sourceLabel(item:CatalogSong){
  const link=tabSource(item.tabUrl);
  if(link){
    const url=new URL(link);
    const slug=url.pathname.split('/').filter(Boolean).at(-1);
    if(slug){
      try{return decodeURIComponent(slug).replace(/[-_+]+/g,' ').trim()||url.hostname;}catch{}
    }
    return url.hostname;
  }
  const video=item.recordingId.startsWith('youtube.')?item.recordingId.slice(8):item.videoIds?.[0];
  return video?'YouTube · '+video:item.scoreId.slice(0,10);
}

function catalogSong(row:CatalogSong):CatalogSong{
  const {scoreId,recordingId}=pair(row);
  const listing=publicName(row.listing),tabUrl=tabSource(row.tabUrl);
  const videoIds=relatedVideos(row.videoIds);
  const listed=listing||tabUrl||videoIds.length||recordingId.startsWith('youtube.');
  if(!validId(row.id)||!validDuration(row.duration)||!validFeedback(row)||row.standing==='low'||!listed)
    throw Error('Invalid community song');
  const shared=row.shared&&validScore(row.shared)&&row.shared.scoreId===scoreId?row.shared:undefined;
  return {id:row.id,scoreId,recordingId,...(shared?{shared}:{}),duration:row.duration,...(row.print&&validPrint(row.print)?{print:row.print}:{}),listing,tabUrl,videoIds,
    up:row.up,down:row.down,standing:row.standing};
}

export type RecordingTab=TabSource & {timing?:CatalogSong};

// Older Workers returned links only. Keep those usable, and attach timing
// only to the exact recording or an explicitly linked video.
export function recordingTabs(rows:unknown,recordingId:string):RecordingTab[]{
  if(!Array.isArray(rows)||rows.length>10)return [];
  return rows.flatMap(row=>{
    const tabUrl=tabSource(row?.tabUrl);
    if(!tabUrl||!isHash(row.scoreId)||!validFeedback(row)||row.standing==='low')return [];
    const link:TabSource={scoreId:row.scoreId,tabUrl,up:row.up,down:row.down,standing:row.standing,
      ...(row.related===true?{related:true}:{})};
    if(row.id===undefined)return [link];
    try{
      const timing=catalogSong({...link,id:row.id,recordingId:row.recordingId,duration:row.duration,
        listing:row.listing,print:row.print,videoIds:row.videoIds});
      const matches=link.related
        ?recordingId.startsWith('youtube.')&&isHash(timing.recordingId)&&timing.videoIds?.includes(recordingId.slice(8))
        :timing.recordingId===recordingId;
      return [matches?{...link,timing}:link];
    }catch{return [link];}
  });
}

export function catalogPage(data:CatalogPage):CatalogPage{
  if(!Array.isArray(data?.items)||data.items.length>catalogSize||typeof data.more!=='boolean')throw Error('Invalid song list');
  const items=data.items.map(catalogSong);
  const scores=data.scores??[];
  if(!Array.isArray(scores)||items.length+scores.length>catalogSize||!scores.every(validScore))throw Error('Invalid public scores');
  return {items,more:data.more,...(scores.length?{scores}:{})};
}
