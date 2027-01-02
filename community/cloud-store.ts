import {reserveUpload} from './cloud-budget.ts';
import type {Parsed} from './cloud-project.ts';
import {tabSource} from '../src/sync/tab-source.ts';
import {searchText} from '../src/sync/community-catalog.ts';

export type Storage={DB:D1Database;SCORES:R2Bucket};
export type Reply=(value:unknown,status?:number)=>Response;
export const visible='p.public=1 AND EXISTS(SELECT 1 FROM members m WHERE m.id=p.owner AND m.disabled=0)';

// Immutable R2 keys let a failed or stale write leave the current copy intact.
// A trigger queues retired objects so transient R2 failures can be retried.
export async function collect(env:Storage){
  const rows=await env.DB.prepare('SELECT key FROM discarded_objects LIMIT 50').all<{key:string}>();
  if(!rows.results.length)return;
  await env.SCORES.delete(rows.results.map(r=>r.key));
  await env.DB.batch(rows.results.map(r=>env.DB.prepare('DELETE FROM discarded_objects WHERE key=?').bind(r.key)));
}

export async function store(env:Storage,owner:string,file:Parsed,reply:Reply){
  const {name,options,scoreId,recordingId,track,markers,digest,project}=file;
  const db=env.DB;
  const pub=options.access==='public',p=pub?options.permission:undefined;
  const id=crypto.randomUUID(),key=(pub?'scores/':'private/')+crypto.randomUUID();
  let edition:string|null=pub?id:null,family=edition,revision=1;
  const parent=p?.revisionOf||p?.alternativeTo;
  if(parent){
    const row=await db.prepare(`SELECT family,edition,owner,revision FROM projects p WHERE id=? AND ${visible}`)
      .bind(parent).first<{family:string;edition:string;owner:string;revision:number}>();
    if(!row)return reply(null,404);
    family=row.family;
    if(p?.revisionOf){
      if(row.owner!==owner)return reply(null,403);
      edition=row.edition;
      revision=row.revision+1;
    }
  }
  const bytes=project.size,now=Date.now();
  const values=[key,digest,bytes,name.title,name.artist,track,now,markers];
  const quota=256*1024*1024;
  const previous=!pub&&options.previous;
  const write=previous?db.prepare(`UPDATE projects SET object_key=?,digest=?,bytes=?,title=?,artist=?,track=?,
      updated=?,markers=?,revision=revision+1 WHERE owner=? AND public=0 AND score=? AND recording=? AND digest=?
      AND (SELECT total(bytes) FROM projects WHERE owner=?)-bytes+?<=? RETURNING id`)
    .bind(...values,owner,scoreId,recordingId,previous,owner,bytes,quota):
    db.prepare(`INSERT OR IGNORE INTO projects
      (object_key,digest,bytes,title,artist,track,updated,markers,id,owner,score,recording,public,family,edition,
       revision,previous,label,license,credit,url,searchable)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
      WHERE (SELECT total(bytes)+?<=? AND count(*)<500 FROM projects WHERE owner=?)
      AND (? IS NULL OR EXISTS(SELECT 1 FROM projects p WHERE id=? AND ${visible})) RETURNING id`)
    .bind(...values,id,owner,scoreId,recordingId,pub?1:0,family,edition,revision,parent??null,
      p?.label.trim()??null,p?.license??null,p?.credit.trim()??null,tabSource(p?.url)??null,
      pub?searchText([name.title,name.artist,p?.label,p?.credit,p?.url,recordingId].join(' ')):null,
      bytes,quota,owner,parent??null,parent??null);
  const admission=await reserveUpload(db,key,bytes);
  if(admission!=='ok')return reply({limit:admission},admission==='storage'?507:429);
  let saved;
  try{
    await env.SCORES.put(key,project.stream());
    saved=await write.first<string>('id');
  }finally{
    if(!saved){
      // A conditional write may fail after PUT, or succeed despite a lost
      // response. Queue only an unreferenced object and retain its reservation
      // until R2 acknowledges deletion, including on a later retry.
      await db.prepare(`INSERT OR IGNORE INTO discarded_objects
        SELECT ? WHERE NOT EXISTS(SELECT 1 FROM projects WHERE object_key=?)`).bind(key,key).run();
      await collect(env).catch(()=>{});
    }
  }
  if(!saved)return reply(null,409);
  return reply({id:saved,digest},201);
}

export async function list(db:D1Database,user:string,mine:boolean,words:string[],page:number,family?:string){
  const pageSize=20;
  let where=mine?'p.owner=?':visible;
  if(!mine&&family)where+=' AND p.family=?';
  if(!mine&&!family)where+=' AND NOT EXISTS(SELECT 1 FROM projects newer WHERE newer.edition=p.edition AND newer.revision>p.revision)';
  for(const word of words)where+=' AND instr(p.searchable,?)>0';
  const rows=await db.prepare(`SELECT p.id,p.digest,p.bytes,p.score,p.recording,p.track,p.markers,p.title,p.artist,
    p.updated,p.public,p.family,p.edition,p.revision,p.previous,p.label,p.license,p.credit,p.url,p.owner=? AS mine,
    (SELECT count(*) FROM project_votes WHERE project=p.id AND rating=1) AS up,
    (SELECT count(*) FROM project_votes WHERE project=p.id AND rating=-1) AS down,
    coalesce((SELECT rating FROM project_votes WHERE project=p.id AND voter=?),0) AS vote
    FROM projects p WHERE ${where}
    ORDER BY ${mine?'':family?'p.edition,p.revision DESC,':'(up-down) DESC,'}p.updated DESC,p.id LIMIT ? OFFSET ?`)
    .bind(user,user,...(mine?[user]:family?[family]:[]),...words,pageSize+1,pageSize*page).all();
  return {items:rows.results.slice(0,pageSize),more:rows.results.length>pageSize};
}
