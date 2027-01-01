import {tr} from '../i18n/i18n.ts';
import {importSong} from '../notation/import-score.ts';
import { fileId } from './file-id.ts';
import {songDetails} from './song-stats.ts';
import { listTracks,targetsFor,fretboardFor } from '../notation/score.ts';
import { videoId } from '../sync/youtube.ts';
import { readSong, songKey, type Song } from './song-store.ts';
import { suggest, type Info } from './song-meta.ts';

export interface ParsedSong {file:File;scoreId:string;track:number;trackName:string;details?:Song['details']}

export async function inspectSong(file:File|undefined,recording:File|undefined,pasted:boolean){
  let duration:number|undefined;
  let tags:Partial<Info>&{album?:string}={};
  if(recording){
    try {
      const {parseBlob}=await import('music-metadata');
      const data=await parseBlob(recording,{skipCovers:true});
      tags=data.common;
      duration=data.format.duration;
    } catch { /* Untagged or unsupported recording, use the filename. */ }
  }
  const bytes=await file?.arrayBuffer();
  const score=bytes && await importSong(new Uint8Array(bytes),undefined,file?.name);
  const track=score && listTracks(score).find(t=>t.playable);
  const scoreId=bytes && await fileId(bytes);
  const parsed=file && scoreId && track && score?selectTrack(file,scoreId,score,track.index):undefined;
  const info=suggest(score??{},tags,pasted?'':file?.name??'',recording?.name??'');
  if(!info.title && track)info.title=tr('Tablature');
  const message=file && !track?tr('No playable guitar track found.'):score && pasted?
    score.masterBars.length+tr(' Bars detected · Estimated rhythm'):'';
  return {parsed,info,message,score,duration,album:score?.album||tags.album||''};
}

export function selectTrack(file:File,scoreId:string,score:NonNullable<Awaited<ReturnType<typeof importSong>>>,index:number){
  const track=listTracks(score).find(t=>t.playable&&t.index===index);
  if(!track)throw Error(tr('No playable guitar track found.'));
  const board=fretboardFor(score.tracks[index].staves[0]);
  return {file,scoreId,track:index,trackName:track.name,
    details:songDetails(board.tuning,board.uniformCapo??0,targetsFor(score,index).filter(t=>t.notes.length).length,score.masterBars.length,score.tempo)};
}

export async function prepareSong(info:Info,existing:Song|undefined,parsed:ParsedSong|undefined,
  recording:File|undefined,link:string,recordingId?:string){
  const metadata={...info,updated:Date.now()};
  if(existing){
    const [file,sound]=await readSong(existing);
    return {entry:{...existing,...metadata},file,sound};
  }
  const id=videoId(link);
  if(link && (!id || recording))throw Error(tr('Please select a recording or a valid YouTube link.'));
  if(!parsed)throw Error(tr('No playable guitar track found.'));
  const {file,...data}=parsed;
  const backing=recording?{kind:'local' as const,id:recordingId??await fileId(await recording.arrayBuffer()),name:recording.name}
    :id?{kind:'youtube' as const,id}:undefined;
  const entry={...data,...metadata,name:file.name,key:songKey(data.scoreId,backing),backing};
  return {entry,file,sound:recording};
}
