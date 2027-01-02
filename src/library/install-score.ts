import {transport} from '../sync/community-client.ts';
import type {SharedScore} from '../sync/score-wire.ts';
import type {CatalogSong} from '../sync/community-catalog.ts';
import {fetchMarkers,linkedVideo} from '../studio/community-import.ts';
import {checkTimeline} from '../studio/imports.ts';
import {timingRecords} from '../studio/transfer.ts';
import {downloadScore} from './score-sources.ts';
import {savedScore,withSource} from './song-sources.ts';
import {inspectSong,prepareSong,selectTrack} from './song-form.ts';
import {saveSong,type Song} from './song-store.ts';

export async function installScore(origin:string,signal:AbortSignal,rows:Song[],score:SharedScore,video?:string,item?:CatalogSong){
  const file=await downloadScore(origin,score,signal);
  const {parsed,score:music}=await inspectSong(file,undefined,false);
  if(!music||parsed?.scoreId!==score.scoreId)throw Error('No playable score');
  const track=selectTrack(file,score.scoreId,music,score.track);
  const link=video?'https://youtu.be/'+video:'';
  const {entry}=await prepareSong({title:score.title,artist:score.artist},undefined,track,undefined,link);
  const existing=savedScore(rows,score,video);
  if(existing)return existing;
  const previous=rows.filter(s=>s.scoreId===score.scoreId);
  // Preserve library metadata, alternate recordings and the stable key when
  // importing a video for an existing arrangement.
  const song:Song=previous.length===1?withSource(previous[0],entry.backing):entry;
  song.publication={id:score.id,credit:score.credit,license:score.license,url:score.url};
  let timing;
  if(item&&video&&item.scoreId===score.scoreId){
    const linked=linkedVideo(item,score.scoreId,undefined,link);
    if(linked||item.recordingId==='youtube.'+video){
      const markers=await fetchMarkers(transport(origin,'',signal),item,linked);
      checkTimeline(music,markers,item.duration);
      timing=timingRecords(song,markers,linked?item.duration:undefined);
    }
  }
  signal.throwIfAborted();
  await saveSong(song,file,undefined,true,timing);
  return song;
}
