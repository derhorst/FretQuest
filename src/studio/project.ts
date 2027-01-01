import {tr} from '../i18n/i18n.ts';
import {fileId} from '../library/file-id.ts';
import {scoreExtensions} from '../notation/import-score.ts';
import {identity,validId,isHash,cleanSettings,type Identity,type Settings} from './transfer.ts';
import type {Song} from '../library/song-store.ts';

// The length-prefixed UTF-8 manifest lets us slice binary files without converting
// recordings to base64 or buffering them all just to display project metadata.
export type Manifest={
  format:'fretted';version:1;title:string;artist:string;source:Identity;workId:string;parentScoreId?:string;
  score:{ext:string;size:number};audio?:{ext:string;size:number};settings:Settings;
};
const magic='FRETTED\n';
const maxHeader=4000000;
const audioTypes=['.mp3','.flac','.wav','.webm','.ogg','.oga','.opus','.aac','.m4a','.mp4'];
const ext=(f:File)=>f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
function validate(m:Manifest){
  const size=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=512*1024*1024;
  if(m?.format!=='fretted'||m.version!==1||!validId(m.source)||!isHash(m.workId)||
    (m.parentScoreId!==undefined&&!isHash(m.parentScoreId))||!m.settings||typeof m.title!=='string'||
    !m.title.trim()||m.title.length>500||typeof m.artist!=='string'||m.artist.length>500||
    !size(m.score?.size)||![...scoreExtensions.split(','),'.fretarr'].includes(m.score.ext)||
    (m.audio&&(!size(m.audio.size)||!audioTypes.includes(m.audio.ext)))||
    Boolean(m.audio)!==/^[a-f0-9]{64}$/.test(m.source.recordingId)||
    (m.settings.timing&&!m.source.recordingId))throw Error(tr('Invalid or unsupported Fretted project.'));
  m.settings=cleanSettings(m.settings);
  return m;
}
export function pack(song:Song,score:File,audio:File|undefined,settings:Settings,include:{score:boolean;audio:boolean}){
  const m=validate({format:'fretted',version:1,title:song.title,artist:song.artist??'',source:identity(song),
    workId:song.workId??song.scoreId,parentScoreId:song.parentScoreId,
    score:{ext:ext(score),size:include.score?score.size:0},
    audio:audio?{ext:ext(audio),size:include.audio?audio.size:0}:undefined,settings});
  const header=new TextEncoder().encode(JSON.stringify(m));
  if(header.length>maxHeader)throw Error(tr('Project too large.'));
  const length=new DataView(new ArrayBuffer(4));
  length.setUint32(0,header.length);
  return new Blob([magic,length,header,...(include.score?[score]:[]),...(include.audio&&audio?[audio]:[])],
    {type:'application/octet-stream'});
}
export async function unpack(file:Blob){
  const prefix=await file.slice(0,12).arrayBuffer();
  if(prefix.byteLength!==12||new TextDecoder().decode(prefix.slice(0,8))!==magic)throw Error(tr('Invalid Fretted project.'));
  const offset=12+new DataView(prefix).getUint32(8);
  if(offset>maxHeader+12||offset>file.size)throw Error(tr('Invalid project size.'));
  const manifest=validate(JSON.parse(await file.slice(12,offset).text()));
  const split=offset+manifest.score.size;
  if(split+(manifest.audio?.size??0)!==file.size)throw Error(tr('Invalid project size.'));
  const score=offset<split?new File([file.slice(offset,split)],'score'+manifest.score.ext):undefined;
  const audio=manifest.audio?.size?new File([file.slice(split)],'recording'+manifest.audio.ext):undefined;
  if(score)await verify(score,manifest.source.scoreId);
  if(audio)await verify(audio,manifest.source.recordingId);
  return {manifest,score,audio};
}
export async function verify(file:File,id:string){
  if(await fileId(await file.arrayBuffer())!==id)throw Error(tr('The file does not match this project.'));
  return file;
}
