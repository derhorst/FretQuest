import {pack,unpack} from '../studio/project.ts';
import {settingsFor,restorePractice,timingRecords} from '../studio/transfer.ts';
import {checkTimeline} from '../studio/imports.ts';
import {CommunityError} from '../sync/community-client.ts';
import {maxScore,type Project} from '../sync/cloud-wire.ts';
import {inspectSong,prepareSong,selectTrack} from './song-form.ts';
import {readSong,saveSong,type Song} from './song-store.ts';
import {withSource} from './song-sources.ts';
import {fileId} from './file-id.ts';
import {baseline,remember,localCopy,syncDirection} from './cloud-state.ts';
import type {Cloud} from './cloud-client.ts';

export async function makeProject(song:Song,publish=false,includeAudio=false,includeParts=false){
  const omit=song.backing?.kind==='local'&&(publish||!includeAudio);
  const source=omit?withSource(song,undefined):song;
  const [file,audio]=await readSong(source);
  if(file.size>maxScore)throw new CommunityError(413);
  const settings=settingsFor(source);
  if(publish&&!includeParts)delete settings.practice;
  return pack(source,file,audio,settings,{score:true,audio:!!audio});
}

export async function install(client:Cloud,p:Project,rows:Song[],replace=false){
  const saved=localCopy(rows,p);
  const {manifest:m,score,audio}=await unpack(await client.download(p));
  if(!score||m.source.scoreId!==p.score||m.source.recordingId!==p.recording||m.source.track!==p.track||
     Boolean(m.audio)!==Boolean(audio)||(p.public&&(audio||m.score.ext==='.psarc')))throw Error('Invalid project');
  const data=await inspectSong(score,audio,false);
  if(!data.score||!data.parsed)throw Error('Unplayable score');
  const track=selectTrack(score,p.score,data.score,p.track);
  const link=p.recording.startsWith('youtube.')?'https://youtu.be/'+p.recording.slice(8):'';
  const {entry}=await prepareSong({title:p.title,artist:p.artist},undefined,track,audio,link,audio?p.recording:undefined);
  const song:Song={...entry,workId:m.workId,parentScoreId:m.parentScoreId};
  const keepAudio=saved?.backing?.kind==='local'&&!p.recording;
  if(saved)song.key=saved.key;
  if(keepAudio)song.backing=saved.backing;
  if(p.public){
    const {id,revision,credit,license,url,label}=p;
    song.publication={id,revision,credit,license,url,label};
  }
  const settings=m.settings;
  if(settings.timing)checkTimeline(data.score,settings.timing,data.duration);
  client.signal.throwIfAborted();
  const target=saved&&!replace?{...saved,publication:saved.publication??song.publication}:song;
  const recording=keepAudio?(await readSong(saved))[1]:audio;
  client.signal.throwIfAborted();
  await saveSong(target,score,recording,!replace,timingRecords(target,settings.timing,undefined,replace),replace);
  if(target.track===song.track&&!restorePractice(target,settings,replace))throw Error('Practice settings unavailable');
  if(!p.public)remember(p);
  return target;
}

// Sync is opt-in per song. Never publish, propagate deletes or upload a
// previously unlinked local song from a background scan.
export async function synchronize(client:Cloud,items:Project[],rows:Song[],progress:(title:string)=>void){
  const conflicts:string[]=[];
  let uploaded=0,downloaded=0;
  for(const p of items){
    if(p.public)continue;
    client.signal.throwIfAborted();
    progress(p.title);
    const local=localCopy(rows,p);
    const blob=local?await makeProject(local,false,!!p.recording):undefined;
    const digest=blob&&await fileId(await blob.arrayBuffer());
    const direction=syncDirection(p.digest,digest,baseline(p.id));
    if(direction==='same')remember(p);
    else if(direction==='download'){
      await install(client,p,rows,true);
      downloaded++;
    }else if(direction==='upload'&&blob){
      remember(await client.upload(blob,{access:'private',previous:p.digest}));
      uploaded++;
    }else conflicts.push(p.id);
  }
  return {uploaded,downloaded,conflicts};
}
