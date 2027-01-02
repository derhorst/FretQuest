import type {Project} from '../sync/cloud-wire.ts';
import {findSource} from './song-sources.ts';
import type {Song} from './song-store.ts';

export function localCopy(rows:Song[],p:Project){
  if(!p.public&&!p.recording){
    const matches=rows.filter(s=>s.scoreId===p.score&&s.track===p.track);
    if(matches.length===1&&matches[0].backing?.kind==='local')return matches[0];
  }
  return findSource(rows,p.score+'.'+(!p.recording?'solo.':p.recording.startsWith('youtube.')?p.recording:'local.'+p.recording));
}

// Only private copies explicitly linked by this account have a baseline.
// A library on a new device may already have local edits to the same score.
export function syncDirection(remote:string,local?:string,baseline?:string|null){
  if(!local)return 'download';
  if(remote===local)return 'same';
  if(local===baseline)return 'download';
  if(remote===baseline)return 'upload';
  return 'conflict';
}

const key=(id:string)=>'fretted.cloud.base.'+id;
export function baseline(id:string){
  try{return localStorage.getItem(key(id));}catch{return null;}
}
export function remember(project:{id:string;digest:string}){
  try{localStorage.setItem(key(project.id),project.digest);}catch{ /* Ask before merging next time. */ }
}
