import {tr} from '../i18n/i18n.ts';
import {isVideoId} from '../sync/video-id.ts';
import type {Backing,Song} from './song-store.ts';

export function songKey(scoreId:string,backing?:Backing){
  return [scoreId,backing?.kind??'solo',backing?.id??''].join('.');
}

// The library key remains stable when the player switches between recordings.
// Source keys still identify a specific recording for imports and older URLs.
export function sources(song:Song):Array<Backing|undefined>{
  const options:Array<Backing|undefined>=[song.backing,...(song.alternates??[])];
  if(song.backing&&song.key===songKey(song.scoreId))options.push(undefined);
  return options;
}

export function withSource(song:Song,backing?:Backing):Song{
  const key=songKey(song.scoreId,backing);
  const alternates=sources(song).filter((b):b is Backing=>!!b&&songKey(song.scoreId,b)!==key);
  return {...song,backing,alternates};
}

export function videoSource(id:string):Backing{
  if(!isVideoId(id))throw Error(tr('Please include a valid YouTube video link.'));
  return {kind:'youtube',id};
}

export function findSource(rows:Song[],key:string){
  for(const song of rows){
    if(!key.startsWith(song.scoreId+'.'))continue;
    for(const backing of sources(song)){
      if(songKey(song.scoreId,backing)===key)return withSource(song,backing);
    }
  }
}

// A library key can refer to a different active recording. A link from
// community results explicitly requests the recording shown in the result.
export function sourceLink(song:Song){
  return 'practice.html?'+new URLSearchParams({song:song.key,source:songKey(song.scoreId,song.backing)});
}

export function findSong(rows:Song[],key:string,source?:string|null){
  const song=rows.find(s=>s.key===key)??findSource(rows,key);
  return song&&source?findSource([song],source):song;
}

function scoreIdentity(song:Song){
  return JSON.stringify([song.scoreId,song.track,song.title,song.artist,song.workId??song.scoreId,song.parentScoreId]);
}

export function savedOriginal(rows:Song[],song:Song){
  const exact=rows.find(s=>s.key===song.key);
  if(exact||song.backing?.kind!=='youtube')return exact;
  const id=scoreIdentity(song);
  const matches=rows.filter(s=>scoreIdentity(s)===id);
  if(matches.length===1)return matches[0];
}

// Old releases copied the score metadata when linking a video. Only combine
// matching copies with an unambiguous original, never different tracks or edits.
export function linkedCopies(rows:Song[]){
  const groups=new Map<string,Song[]>();
  for(const song of rows){
    const id=scoreIdentity(song);
    const group=groups.get(id)??[];
    group.push(song);
    groups.set(id,group);
  }
  const changes:{song:Song;copies:Song[]}[]=[];
  for(const group of groups.values()){
    if(group.length<2)continue;
    const originals=group.filter(s=>s.backing?.kind!=='youtube');
    if(originals.length>1)continue;
    const first=originals[0]??group.reduce((a,b)=>a.updated<=b.updated?a:b);
    const copies=group.filter(s=>s!==first);
    let song=first;
    for(const copy of copies)song=withSource(song,copy.backing);
    changes.push({song:withSource(song,first.backing),copies});
  }
  return changes;
}

export function savedScore(rows:Song[],score:Pick<Song,'scoreId'>,video?:string){
  const key=songKey(score.scoreId,video?videoSource(video):undefined);
  return findSource(rows,key)??(!video?rows.find(row=>row.scoreId===score.scoreId):undefined);
}
