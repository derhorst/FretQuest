import {fileId} from '../library/file-id.ts';
import type {Info} from '../library/song-meta.ts';
import {publicName,type CatalogSong} from '../sync/community-catalog.ts';
import {tabSource,type TabSource} from '../sync/tab-source.ts';
import {isVideoId,videoId} from '../sync/video-id.ts';
import {videosFor} from './community-import.ts';

export type TabChoice={
  source:CatalogSong|TabSource;
  origin:string;
  video?:string;
  audio?:File;
};

export function selectedVideo(item:CatalogSong,query='',relatedOnly=false){
  const videos=relatedOnly?item.videoIds??[]:videosFor(item);
  const id=videoId(query)??query.trim();
  return isVideoId(id)&&videos.includes(id)?id:videos.find(isVideoId);
}

const ultimateGuitar=/^(?:tabs\.|www\.)?ultimate-guitar\.com$/;
const tabPath=/^\/tab\/([^/]+)\/([^/]+?)-(chords?|tabs?|guitar-pro(?:-tabs?)?|power-tab|bass|ukulele|drum|pro|official)(?:-ver-?\d+)?-\d+\/?$/i;

// Use shared links for editable name suggestions only. Every import
// screen accepts both files and pasted tabs.
export function tabInfo(value:unknown):Info|undefined{
  const link=tabSource(value);
  if(!link)return;
  const url=new URL(link);
  if(!ultimateGuitar.test(url.hostname))return;
  let path:string;
  try{path=decodeURIComponent(url.pathname);}catch{return;}
  const match=path.match(tabPath);
  if(!match)return;
  const label=(slug:string)=>slug.replace(/[-_+]+/g,' ').trim()
    .replace(/(^|\s)\p{L}/gu,s=>s.toUpperCase());
  return publicName({title:label(match[2]),artist:label(match[1])});
}

export function importInfo(source:TabChoice['source'],score:Partial<Info>,fallback:Info):Info{
  const listing='listing' in source?source.listing:undefined;
  const inferred=tabInfo(source.tabUrl);
  return {
    title:listing?.title||score.title?.trim()||inferred?.title||fallback.title,
    artist:listing?.artist||score.artist?.trim()||inferred?.artist||fallback.artist
  };
}

// Preserve chord columns. Strip only formatting artifacts and standalone
// controls commonly copied alongside a tab. Try original bytes first.
export function cleanPaste(text:string){
  return text.replace(/[\u200b\u2060\ufeff]/g,'').replace(/[\u00a0\u202f]/g,' ')
    .replace(/\r\n?/g,'\n').split('\n')
    .filter(line=>!/^\s*(?:autoscroll|scroll speed|show chords|hide chords|add to favorites|print tab|listen backing track|font size|auto-scroll|transpose\s*[+-]?\d+)\s*$/i.test(line))
    .join('\n');
}

// A textarea normalizes Windows line endings. Recover the exact file bytes
// only for equivalent line endings and a final newline. Never trim chord
// indentation or transfer timing to text with different musical content.
export async function pastedTab(text:string,scoreId?:string){
  const file=(value:string)=>new File([value],'Tablature.txt',{type:'text/plain'});
  const cleaned=cleanPaste(text);
  if(!scoreId)return file(cleaned);
  const lf=text.replace(/\r\n?/g,'\n');
  const body=lf.replace(/\n+$/,'');
  for(const value of new Set([lf,body,body+'\n',cleaned,cleaned.trimEnd(),cleaned.trimEnd()+'\n'])){
    for(const encoded of new Set([value,value.replaceAll('\n','\r\n')])){
      const candidate=file(encoded);
      if(await fileId(await candidate.arrayBuffer())===scoreId)return candidate;
    }
  }
  return file(cleaned);
}
