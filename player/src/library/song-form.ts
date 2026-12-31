import {tr} from '../i18n/i18n.ts';
import {importSong} from '../notation/import-score.ts';
import { fileId } from './file-id.ts';
import {songDetails} from './song-stats.ts';
import { listTracks,targetsFor,fretboardFor } from '../notation/score.ts';
import { videoId } from '../sync/youtube.ts';
import { readSong, songKey, type Song } from './song-store.ts';
import { suggest, type Info } from './song-meta.ts';

export interface ParsedSong {file:File;scoreId:string;track:number;trackName:string}

export async function inspectSong(file:File|undefined,recording:File|undefined,pasted:boolean){
  let tags:Partial<Info>={};
  if(recording){
    try {
      const {parseBlob}=await import('music-metadata');
      tags=(await parseBlob(recording,{skipCovers:true})).common;
    } catch { /* Untagged or unsupported recording, use the filename. */ }
  }
  const bytes=await file?.arrayBuffer();
  const score=bytes && await importSong(new Uint8Array(bytes),undefined,file?.name);
  const track=score && listTracks(score).find(t=>t.playable);
  const scoreId=bytes && await fileId(bytes);
  const board=score&&track?fretboardFor(score.tracks[track.index].staves[0]):undefined;
  const parsed=file && scoreId && track && score && board?{file,scoreId,track:track.index,trackName:track.name,
    details:songDetails(board.tuning,board.uniformCapo??0,targetsFor(score,track.index).filter(t=>t.notes.length).length,score.masterBars.length,score.tempo)}:undefined;
  const info=suggest(score??{},tags,pasted?'':file?.name??'',recording?.name??'');
  if(!info.title && track)info.title=tr('Tablature');
  const message=file && !track?tr('No playable guitar track found.'):score && pasted?
    score.masterBars.length+tr(' Bars detected · Estimated rhythm'):'';
  return {parsed,info,message};
}

export async function prepareSong(info:Info,existing:Song|undefined,parsed:ParsedSong|undefined,
  recording:File|undefined,link:string){
  const metadata={...info,updated:Date.now()};
  if(existing){
    const [file,sound]=await readSong(existing);
    return {entry:{...existing,...metadata},file,sound};
  }
  const id=videoId(link);
  if(link && (!id || recording))throw Error(tr('Please select a recording or a valid YouTube link.'));
  if(!parsed)throw Error(tr('No playable guitar track found.'));
  const {file,...data}=parsed;
  const backing=recording?{kind:'local' as const,id:await fileId(await recording.arrayBuffer()),name:recording.name}
    :id?{kind:'youtube' as const,id}:undefined;
  const entry={...data,...metadata,name:file.name,key:songKey(data.scoreId,backing),backing};
  return {entry,file,sound:recording};
}
