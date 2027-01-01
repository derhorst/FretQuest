import {pageSize,type Cursor,type Contribution} from '../src/sync/community-account.ts';
import {maxRequest,pair,submission,validId} from '../src/sync/community-wire.ts';
import {timingIssue,timingQuality,type Feedback} from '../src/sync/community-rating.ts';
import {readTabSources,tabSource} from '../src/sync/tab-source.ts';
import {relatedVideos} from '../src/sync/video-id.ts';

type Row=Feedback & {id:string;duration:number;anchors:string;tabUrl:string|null;videos:string};
const videoList=`(SELECT json_group_array(v.video_id) FROM proposal_videos v WHERE v.proposal_id=p.id) AS videos`;
function videoFields(json:string){
  const videoIds=relatedVideos(JSON.parse(json));
  return videoIds.length?{videoIds}:{};
}

export async function listProposals(db:D1Database,author:string,cursor?:Cursor){
  const {results}=await db.prepare(`
    SELECT id,score_id AS scoreId,recording_id AS recordingId,created_at AS createdAt,
      CASE WHEN status='revoked' THEN 'revoked' WHEN superseded=1 THEN 'superseded'
        WHEN standing='low' THEN 'hidden' ELSE status END AS status,
      duration,json_array_length(anchors) AS markers,up,down,standing,tab_url AS tabUrl,${videoList}
    FROM community_scores p WHERE author_id=?
      AND (created_at,id)<(?,?)
    ORDER BY created_at DESC,id DESC LIMIT ?`)
    .bind(author,cursor?.createdAt??Number.MAX_SAFE_INTEGER,cursor?.id??'',pageSize+1).all<Contribution & {videos:string}>();
  const items=results.slice(0,pageSize).map(({videos,...item})=>({...item,...videoFields(videos)}));
  return {items,more:results.length>pageSize};
}

export async function find(db:D1Database,source:ReturnType<typeof pair>){
  // Rank the whole pair before limiting the response, so new uploads cannot
  // displace established suggestions by pushing them out of the newest ten.
  const rows=await db.prepare(`
    SELECT id,duration,anchors,up,down,standing,tab_url AS tabUrl,${videoList} FROM community_visible p
    WHERE score_id=? AND recording_id=? AND version=1 AND length(anchors)<=?
    ORDER BY (0.8*trust+0.2*quality) DESC, id LIMIT 10`)
    .bind(source.scoreId,source.recordingId,maxRequest).all<Row>();
  return rows.results.flatMap(({id,duration,anchors,up,down,standing,tabUrl,videos})=>{
    try{
      if(!validId(id))return [];
      const data=submission({...source,duration,anchors:JSON.parse(anchors)});
      if(timingIssue(data.anchors,duration))return [];
      return [{...data,id,up,down,standing,tabUrl:tabSource(tabUrl),...videoFields(videos)}];
    }catch{return [];}
  });
}

export async function sources(db:D1Database,recordingId:string){
  const video=recordingId.startsWith('youtube.')?recordingId.slice(8):null;
  const {results}=await db.prepare(`
    WITH matches AS (
      SELECT id,score_id AS scoreId,tab_url AS tabUrl,up,down,standing,
        recording_id<>? AS related,0.8*trust+0.2*quality AS rank
      FROM community_visible WHERE tab_url IS NOT NULL AND version=1
        AND (recording_id=? OR id IN (SELECT proposal_id FROM proposal_videos WHERE video_id=?))
    )
    SELECT scoreId,tabUrl,up,down,standing,related FROM (
      SELECT *,row_number() OVER (PARTITION BY tabUrl ORDER BY related,rank DESC,id) AS position FROM matches
    ) WHERE position=1 ORDER BY related,rank DESC,tabUrl LIMIT 10`).bind(recordingId,recordingId,video).all();
  return readTabSources(results.map(row=>({...row,related:row.related===1})));
}

export async function submit(db:D1Database,author:string,proposal:ReturnType<typeof submission>,tabUrl?:string){
  const {scoreId,recordingId,duration,anchors}=proposal;
  const id=crypto.randomUUID();
  const timeline=anchors.map(a=>[a.bar,Math.round(a.seconds*1000)]);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(timeline)));
  const timingId=btoa(String.fromCharCode(...new Uint8Array(hash)));
  const results=await db.batch([
    db.prepare('INSERT OR IGNORE INTO arrangements(score_id) VALUES (?)').bind(scoreId),
    db.prepare('INSERT OR IGNORE INTO recordings(id) VALUES (?)').bind(recordingId),
    db.prepare(`INSERT INTO proposals
      (id,score_id,recording_id,author_id,version,duration,anchors,status,quality,timing_id,tab_url,previous_id)
      VALUES (?,?,?,?,1,?,?,'published',?,?,?,(SELECT id FROM proposals WHERE score_id=? AND recording_id=?
        AND author_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1))
      ON CONFLICT DO NOTHING`)
      .bind(id,scoreId,recordingId,author,duration,JSON.stringify(anchors),
        timingQuality(anchors,duration),timingId,tabUrl??null,scoreId,recordingId,author)
  ]);
  return results[2].meta.changes?id:undefined;
}
