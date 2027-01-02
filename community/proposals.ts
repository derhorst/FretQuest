import {catalogSize,searchText,type Listing,type Fingerprint,type CatalogSong} from '../src/sync/community-catalog.ts';
import type {SharedScore} from '../src/sync/score-wire.ts';
import {pageSize,type Cursor,type Contribution} from '../src/sync/community-account.ts';
import {maxRequest,pair,submission,validId} from '../src/sync/community-wire.ts';
import {timingIssue,timingQuality,type Feedback} from '../src/sync/community-rating.ts';
import {tabSource} from '../src/sync/tab-source.ts';
import {relatedVideos} from '../src/sync/video-id.ts';

type Row=Feedback & {id:string;duration:number;anchors:string;tabUrl:string|null;videos:string};
const videoList=`(SELECT json_group_array(v.video_id) FROM proposal_videos v WHERE v.proposal_id=p.id) AS videos`;
function videoFields(json:string){
  const videoIds=relatedVideos(JSON.parse(json));
  return videoIds.length?{videoIds}:{};
}

type PublicFields={public_title:string|null;public_artist:string|null;videos:string};
function publicFields<T extends PublicFields>({public_title,public_artist,videos,...item}:T){
  return {...item,...(public_title?{listing:{title:public_title,artist:public_artist??''}}:{}),...videoFields(videos)};
}

type PrintFields={content_id:string|null;grid_id:string;track:number};
function catalogFields<T extends PublicFields & PrintFields>({content_id,grid_id,track,...row}:T){
  return {...publicFields(row),...(content_id?{print:{contentId:content_id,gridId:grid_id,track}}:{})};
}

export function nameFields(listing?:Listing){
  return [listing?.title??null,listing?.artist??null,listing?searchText(listing.title+' '+listing.artist):null];
}

export async function searchCatalog(db:D1Database,words:string[],page:number){
  // Match whole sets of words in any order. Keep the returned page independent
  // of private account data and large marker arrays. Only one result per pair.
  const filters=words.map(()=>'instr(haystack,?)>0').join(' AND ')||'1';
  const {results}=await db.prepare(`
    WITH searchable AS (
      SELECT p.id,p.score_id AS scoreId,recording_id AS recordingId,duration,public_title,public_artist,
        tab_url AS tabUrl,up,down,standing,p.created_at,0.8*trust+0.2*quality AS rank,${videoList},
        coalesce(s.searchable,'')||' '||coalesce(search_name,'')||' '||lower(coalesce(tab_url,''))||' '||
        CASE WHEN recording_id LIKE 'youtube.%' THEN lower(substr(recording_id,9)) ELSE '' END||' '||
        coalesce((SELECT lower(group_concat(video_id,' ')) FROM proposal_videos v WHERE v.proposal_id=p.id),'') AS haystack
      FROM community_visible p LEFT JOIN public_scores s ON s.score_id=p.score_id WHERE version=1 AND
        (public_title IS NOT NULL OR tab_url IS NOT NULL OR recording_id LIKE 'youtube.%'
          OR EXISTS(SELECT 1 FROM proposal_videos v WHERE v.proposal_id=p.id))
    ), ranked AS (
      SELECT *,row_number() OVER (PARTITION BY scoreId,recordingId ORDER BY rank DESC,id) AS position
      FROM searchable WHERE ${filters}
    ), entries AS (
      SELECT id,scoreId,recordingId,duration,public_title,public_artist,tabUrl,up,down,standing,videos,rank,created_at
      FROM ranked WHERE position=1
      UNION ALL
      SELECT s.id,s.score_id,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0.5,s.created_at
      FROM public_scores s WHERE (${filters.replaceAll('haystack','s.searchable')})
        AND NOT EXISTS(SELECT 1 FROM ranked r WHERE r.scoreId=s.score_id)
    )
    SELECT e.*,f.content_id,f.grid_id,f.track,s.id AS publication,s.bytes,s.metadata
    FROM entries e LEFT JOIN proposal_fingerprints f ON f.proposal_id=e.id
      LEFT JOIN public_scores s ON s.score_id=e.scoreId
    ORDER BY publication IS NOT NULL DESC,rank DESC,e.created_at DESC,e.id LIMIT ? OFFSET ?`)
    .bind(...words,...words,catalogSize+1,page*catalogSize).all<CatalogSong & PublicFields & PrintFields & {
      publication:string;bytes:number;metadata:string;rank:number;created_at:number
    }>();
  const scores:SharedScore[]=[],items:CatalogSong[]=[];
  for(const {publication,bytes,metadata,rank,created_at,...row} of results.slice(0,catalogSize)){
    const shared=publication?{...JSON.parse(metadata),id:publication,scoreId:row.scoreId,bytes}:undefined;
    if(!row.recordingId){scores.push(shared);continue;}
    items.push({...catalogFields(row),...(shared?{shared}:{})});
  }
  return {items,more:results.length>catalogSize,...(scores.length?{scores}:{})};
}

export async function listProposals(db:D1Database,author:string,cursor?:Cursor){
  const {results}=await db.prepare(`
    SELECT id,score_id AS scoreId,recording_id AS recordingId,created_at AS createdAt,
      CASE WHEN status='revoked' THEN 'revoked' WHEN superseded=1 THEN 'superseded'
        WHEN standing='low' THEN 'hidden' ELSE status END AS status,
      (SELECT content_id FROM proposal_fingerprints WHERE proposal_id=p.id) AS fingerprint,
      public_title,public_artist,duration,json_array_length(anchors) AS markers,up,down,standing,tab_url AS tabUrl,${videoList}
    FROM community_scores p WHERE author_id=?
      AND (created_at,id)<(?,?)
    ORDER BY created_at DESC,id DESC LIMIT ?`)
    .bind(author,cursor?.createdAt??Number.MAX_SAFE_INTEGER,cursor?.id??'',pageSize+1).all<Contribution & PublicFields & {fingerprint:string|null}>();
  const items=results.slice(0,pageSize).map(({fingerprint,...row})=>({...publicFields(row),...(fingerprint?{hasPrint:true}:{})}));
  return {items,more:results.length>pageSize};
}

export async function find(db:D1Database,source:ReturnType<typeof pair>,id?:string){
  // Rank the whole pair before limiting the response, so new uploads cannot
  // displace established suggestions by pushing them out of the newest ten.
  const rows=await db.prepare(`
    SELECT id,duration,anchors,up,down,standing,tab_url AS tabUrl,${videoList} FROM community_visible p
    WHERE score_id=? AND recording_id=? AND version=1 AND length(anchors)<=? AND (? IS NULL OR id=?)
    ORDER BY (0.8*trust+0.2*quality) DESC, id LIMIT 10`)
    .bind(source.scoreId,source.recordingId,maxRequest,id??null,id??null).all<Row>();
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
  // Keep the winning revision and its fingerprint together. The importer
  // retrieves the markers only after matching the score and recording.
  const {results}=await db.prepare(`
    WITH matches AS (
      SELECT p.id,score_id AS scoreId,recording_id AS recordingId,duration,tab_url AS tabUrl,
        public_title,public_artist,up,down,standing,recording_id<>? AS related,0.8*trust+0.2*quality AS rank
      FROM community_visible p WHERE tab_url IS NOT NULL AND version=1
        AND (recording_id=? OR id IN (SELECT proposal_id FROM proposal_videos WHERE video_id=?))
    ), ranked AS (
      SELECT *,row_number() OVER (PARTITION BY tabUrl ORDER BY related,rank DESC,id) AS position FROM matches
    )
    SELECT p.*,f.content_id,f.grid_id,f.track,${videoList}
    FROM ranked p LEFT JOIN proposal_fingerprints f ON f.proposal_id=p.id
    WHERE position=1 ORDER BY related,rank DESC,tabUrl LIMIT 10`)
    .bind(recordingId,recordingId,video).all<CatalogSong & PublicFields & PrintFields & {
      related:number;rank:number;position:number
    }>();
  return results.flatMap(({rank,position,related,tabUrl,...row})=>{
    const url=tabSource(tabUrl);
    return url?[{...catalogFields(row),tabUrl:url,...(related?{related:true}:{})}]:[];
  });
}

export async function submit(db:D1Database,author:string,proposal:ReturnType<typeof submission>,tabUrl?:string,listing?:Listing,print?:Fingerprint){
  const {scoreId,recordingId,duration,anchors}=proposal;
  const id=crypto.randomUUID();
  const timeline=anchors.map(a=>[a.bar,Math.round(a.seconds*1000)]);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(timeline)));
  const timingId=btoa(String.fromCharCode(...new Uint8Array(hash)));
  const results=await db.batch([
    db.prepare('INSERT OR IGNORE INTO arrangements(score_id) VALUES (?)').bind(scoreId),
    db.prepare('INSERT OR IGNORE INTO recordings(id) VALUES (?)').bind(recordingId),
    db.prepare(`INSERT INTO proposals
      (id,score_id,recording_id,author_id,version,duration,anchors,status,quality,timing_id,tab_url,public_title,public_artist,search_name,previous_id)
      VALUES (?,?,?,?,1,?,?,'published',?,?,?,?,?,?,(SELECT id FROM proposals WHERE score_id=? AND recording_id=?
        AND author_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1))
      ON CONFLICT DO NOTHING`)
      .bind(id,scoreId,recordingId,author,duration,JSON.stringify(anchors),
        timingQuality(anchors,duration),timingId,tabUrl??null,...nameFields(listing),scoreId,recordingId,author),
    ...(print?[db.prepare('INSERT INTO proposal_fingerprints SELECT id,?,?,? FROM proposals WHERE id=?')
      .bind(print.contentId,print.gridId,print.track,id)]:[])
  ]);
  return results[2].meta.changes?id:undefined;
}
