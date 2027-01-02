import type {Actor} from './auth.ts';
import {relatedVideos} from '../src/sync/video-id.ts';
import {adminPageSize,type AdminView,type AdminAction,type AdminPage,type ProposalRow,
  type HistoryRow,type MemberRow,type ScoreRow} from '../src/sync/admin-types.ts';

// A legacy unpublished item, a withdrawn revision or a low rating can never be
// turned into a public contribution by the restore action.
const current=`
  SELECT p.id,p.author_id,p.created_at,p.score_id,p.recording_id,p.tab_url,p.up,p.down,
    json_array_length(p.anchors) AS markers,
    CASE WHEN p.status='hidden' THEN 'removed'
      WHEN m.disabled THEN 'blocked' WHEN p.standing='low' THEN 'low'
      ELSE 'published' END AS state
  FROM community_scores p JOIN members m ON m.id=p.author_id
  WHERE p.superseded=0 AND (p.status='published' OR
    (p.status='hidden' AND EXISTS(SELECT 1 FROM admin_events e WHERE e.target=p.id AND e.action='remove')))`;

export async function adminList(db:D1Database,actor:Actor,view:AdminView,query:string,page:number):Promise<AdminPage>{
  const args=[query.toLowerCase(),adminPageSize+1,page*adminPageSize] as const;
  const result=(items:AdminPage['items'])=>({
    items:items.slice(0,adminPageSize),more:items.length>adminPageSize,until:actor.githubUntil
  });
  if(view==='scores'){
    const rows=await db.prepare(`
      SELECT s.id,s.owner AS author,s.created_at AS createdAt,s.score_id AS scoreId,s.bytes,
        json_extract(metadata,'$.title') AS title,json_extract(metadata,'$.artist') AS artist,
        json_extract(metadata,'$.credit') AS credit,json_extract(metadata,'$.url') AS url,
        CASE WHEN s.hidden THEN 'removed' WHEN m.disabled THEN 'blocked' ELSE 'published' END AS state
      FROM shared_scores s JOIN members m ON m.id=s.owner
      WHERE ?1='' OR instr(lower(s.id),?1) OR instr(lower(s.owner),?1) OR instr(s.score_id,?1)
        OR instr(lower(s.metadata),?1) OR instr(s.searchable,?1)
      ORDER BY s.created_at DESC,s.id LIMIT ?2 OFFSET ?3`).bind(...args).all<ScoreRow>();
    return result(rows.results);
  }
  if(view==='members'){
    const rows=await db.prepare(`
      SELECT m.id,m.disabled AS blocked,m.id=?4 AS self,
        (SELECT COUNT(*) FROM (${current}) entries WHERE entries.author_id=m.id) AS count
      FROM members m WHERE ?1='' OR instr(lower(m.id),?1)
      ORDER BY m.disabled DESC,m.id LIMIT ?2 OFFSET ?3`).bind(...args,actor.id).all<MemberRow>();
    return result(rows.results);
  }
  if(view==='history'){
    const rows=await db.prepare(`
      SELECT id,actor,created_at AS createdAt,action,target,reason FROM admin_events
      WHERE ?1='' OR instr(lower(target),?1) OR instr(lower(actor),?1)
        OR instr(lower(reason),?1) OR instr(action,?1)
      ORDER BY id DESC LIMIT ?2 OFFSET ?3`).bind(...args).all<HistoryRow>();
    return result(rows.results);
  }
  const rows=await db.prepare(`
    WITH entries AS (${current})
    SELECT id,author_id AS author,created_at AS createdAt,score_id AS scoreId,
      recording_id AS recordingId,markers,tab_url AS tabUrl,up,down,state,
      (SELECT json_group_array(v.video_id) FROM proposal_videos v WHERE v.proposal_id=p.id) AS videos
    FROM entries p
    WHERE ?1='' OR instr(lower(id),?1) OR instr(lower(author_id),?1) OR instr(score_id,?1)
      OR instr(lower(recording_id),?1) OR instr(lower(tab_url),?1)
      OR EXISTS(SELECT 1 FROM proposal_videos v WHERE v.proposal_id=p.id AND instr(lower(v.video_id),?1))
    ORDER BY created_at DESC,id DESC LIMIT ?2 OFFSET ?3`).bind(...args)
    .all<Omit<ProposalRow,'videoIds'>&{videos:string}>();
  return result(rows.results.map(({videos,...row})=>({...row,videoIds:relatedVideos(JSON.parse(videos))})));
}

export async function adminChange(db:D1Database,actor:Actor,action:AdminAction,id:string,reason:string){
  const member=action==='block'||action==='unblock';
  const target=member
    ? `SELECT id FROM members WHERE id=?1 AND id<>?2 AND disabled=(?3='unblock')`
    : `SELECT id FROM (${current}) WHERE id=?1 AND (state='removed')=(?3='restore')
       UNION ALL SELECT id FROM shared_scores WHERE id=?1 AND hidden=(?3='restore')`;
  // Check the expected target state and active login again within the atomic write.
  const row=await db.prepare(`
    INSERT INTO admin_events(actor,action,target,reason)
    SELECT ?2,?3,id,?4 FROM (${target})
    WHERE EXISTS(SELECT 1 FROM sessions s JOIN members m ON m.id=s.member_id
      WHERE m.id=?2 AND m.subject_hash=?5 AND m.disabled=0 AND s.token_hash=?6
        AND s.expires_at>unixepoch() AND s.github_until>unixepoch())
    RETURNING id`).bind(id,actor.id,action,reason,actor.subject,actor.hash).first();
  return !!row;
}
