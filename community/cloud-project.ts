import {maxOptions,maxProject,maxScore,validUpload,type Upload} from '../src/sync/cloud-wire.ts';
import {isHash,isRecording} from '../src/sync/community-wire.ts';
import {publicName} from '../src/sync/community-catalog.ts';
import {cleanAnchors} from '../src/sync/anchors.ts';
import {scoreExtensions} from '../src/notation/score-extensions.ts';

export async function digest(blob:Blob){
  const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}

// Only the Worker can write R2 objects. A public upload must be a complete
// score-only project, with no trailing recording bytes or local recording ID.
export async function parseUpload(body:Blob){
  const length=new DataView(await body.slice(0,4).arrayBuffer()).getUint32(0);
  if(!length||length>maxOptions)return;
  const options:Upload=JSON.parse(await body.slice(4,4+length).text());
  if(!validUpload(options))return;
  const project=body.slice(4+length);
  if(project.size>maxProject||await project.slice(0,8).text()!=='FRETTED\n')return;
  const start=12+new DataView(await project.slice(8,12).arrayBuffer()).getUint32(0);
  if(start>512*1024)return;
  const m=JSON.parse(await project.slice(12,start).text());
  const name=publicName({title:m.title,artist:m.artist});
  const {scoreId,recordingId,track}=m.source;
  if(!name||m.format!=='fretted'||m.version!==1||!isHash(m.workId)||!isHash(scoreId)||
     (recordingId!==''&&!isRecording(recordingId))||!Number.isInteger(track)||track<0||track>=1024||
     !m.settings||typeof m.settings!=='object'||(m.settings.timing&&!recordingId))return;
  const markers=m.settings.timing?cleanAnchors(m.settings.timing.anchors).length:0;
  const {size,ext}=m.score;
  if(!Number.isInteger(size)||size<=0||size>maxScore||![...scoreExtensions.split(','),'.fretarr'].includes(ext))return;
  const end=start+size;
  if(options.access==='public'&&(m.audio!==undefined||isHash(recordingId)||ext==='.psarc'))return;
  if(isHash(recordingId)){
    if(!/^\.(mp3|flac|wav|webm|ogg|oga|opus|aac|m4a|mp4)$/.test(m.audio.ext)||
       !Number.isInteger(m.audio.size)||m.audio.size<=0||end+m.audio.size!==project.size||
       await digest(project.slice(end))!==recordingId)return;
  }else if(m.audio!==undefined||end!==project.size)return;
  if(await digest(project.slice(start,end))!==scoreId)return;
  return {options,project,name,scoreId,recordingId,track,markers,digest:await digest(project)};
}
export type Parsed=NonNullable<Awaited<ReturnType<typeof parseUpload>>>;
