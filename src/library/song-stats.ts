import {read,save} from '../progress/profile.ts';
import {records} from '../progress/shared.ts';
import type {Song} from './song-store.ts';

export interface SongDetails {tuning:string;capo:number;difficulty:number}
export function songDetails(tuning:readonly number[],capo:number,beats:number,bars:number,bpm:number):SongDetails{
  const open=tuning.join(',');
  const notes=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const name=open==='40,45,50,55,59,64'?'Standard':open==='38,45,50,55,59,64'?'Drop D':tuning.map(n=>notes[n%12]).join(' ');
  // Estimate picking density for a four-beat bar. This isn't a course level.
  const rate=beats/Math.max(1,bars)*bpm/240;
  return {tuning:name,capo,difficulty:rate<2?1:rate<4?2:3};
}
export function songStats(key:string){
  return read('song.'+key,{favorite:false,last:0,accuracy:0,progress:0,best:0});
}
export function updateSong(key:string,patch:Partial<ReturnType<typeof songStats>>){
  save('song.'+key,{...songStats(key),...patch});
}
export function synced(song:Song){
  if(!song.backing)return false;
  const id=(song.backing.kind==='youtube'?'youtube.':'')+song.backing.id;
  try{return !!records.getItem('guitar-detect.sync.v1.'+song.scoreId+'.'+id);}catch{return false;}
}
