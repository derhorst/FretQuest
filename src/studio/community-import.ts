import {sources,withSource} from '../library/song-sources.ts';
import type {Song} from '../library/song-store.ts';
import type {CatalogSong} from '../sync/community-catalog.ts';
import {validFeedback,timingIssue} from '../sync/community-rating.ts';
import {pair,submission} from '../sync/community-wire.ts';
import {videoId} from '../sync/video-id.ts';
import type {Transport} from '../sync/community.ts';

export function videosFor(item:CatalogSong){
  return [...new Set([...(item.recordingId.startsWith('youtube.')?[item.recordingId.slice(8)]:[]),...item.videoIds??[]])];
}

export function libraryScore(songs:Song[],item:CatalogSong){
  const scores=songs.filter(s=>s.scoreId===item.scoreId);
  for(const song of scores){
    const backing=sources(song).find(b=>b&&(b.kind==='youtube'?'youtube.':'')+b.id===item.recordingId);
    if(backing)return withSource(song,backing);
  }
  // Reuse the score, without attaching an unrelated recording.
  if(scores.length===1)return withSource(scores[0],undefined);
}

export function exactSource(item:CatalogSong,scoreId:string,audioId:string|undefined,link:string){
  const video=videoId(link);
  return item.scoreId===scoreId&&item.recordingId===(audioId??(video?'youtube.'+video:''));
}

// Recheck availability at import time. Never substitute a different contributor's
// markers if the selected revision has been withdrawn or replaced.
export async function fetchMarkers(send:Transport,item:CatalogSong){
  const data=await send('find',{...pair(item),id:item.id});
  const result=Array.isArray(data)&&data.length<=10&&data.find(r=>r?.id===item.id);
  if(!result||result.version!==1||result.scoreId!==item.scoreId||result.recordingId!==item.recordingId||
    result.duration!==item.duration||!validFeedback(result)||result.standing==='low')throw Error('Unavailable contribution');
  const {anchors}=submission(result);
  if(timingIssue(anchors,item.duration))throw Error('Invalid marker spacing');
  return {anchors};
}
