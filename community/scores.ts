import {decodeScore,encodeScore,maxMemberBytes,maxMemberScores,textTab,validMeta,type ScoreMeta} from '../src/sync/score-wire.ts';
import {isHash} from '../src/sync/community-wire.ts';
import {searchText} from '../src/sync/community-catalog.ts';

// Accept only known score containers. Do not unpack uploads in the Worker.
// The importer must also parse the score and find a playable guitar track.
function plausible(bytes:Uint8Array,ext:string){
  const prefix=new TextDecoder().decode(bytes.subarray(0,4096));
  if(textTab.test(ext))return !bytes.includes(0)&&!!prefix.trim()&&!/^\s*(?:<(!doctype|html)|ID3|OggS|fLaC|RIFF|FRETTED\n)/i.test(prefix);
  if(ext==='.fretarr'){
    const a=JSON.parse(new TextDecoder().decode(bytes));
    return a?.version===1&&Array.isArray(a.parts)&&Array.isArray(a.order)&&Array.isArray(a.tuning);
  }
  if(ext==='.mid'||ext==='.midi')return prefix.startsWith('MThd');
  if(ext==='.musicxml'||ext==='.xml')return /<(score-partwise|score-timewise|song)[\s>]/i.test(prefix);
  if(/^\.gp[3-5]?$/.test(ext)&&/^FICHIER GUITAR PRO v[3-5]/.test(prefix.slice(1)))return true;
  if((ext==='.gpx'||ext==='.gp6')&&/^BCF[ZS]/.test(prefix))return true;
  if(!prefix.startsWith('PK\x03\x04')||!/^\.(gp[6-8]?|mxl)$/.test(ext))return false;
  const directory=new TextDecoder().decode(bytes);
  if(/\.(mp3|wav|flac|ogg|m4a|opus|aac|webm|mp4)\b/i.test(directory))return false;
  return ext==='.mxl'?directory.includes('META-INF/container.xml'):directory.includes('Content/score.gpif');
}

export async function publishScore(db:D1Database,owner:string,input:{meta:ScoreMeta;scoreId:string;data:string;confirmed:boolean}){
  const {meta,scoreId}=input;
  if(input.confirmed!==true||!validMeta(meta)||!isHash(scoreId)||
    Object.keys(meta).some(k=>!['title','artist','credit','license','url','ext','track','videoId'].includes(k)))return 400;
  let bytes;
  try{
    bytes=decodeScore(input.data);
    if(!plausible(bytes,meta.ext))return 422;
  }catch(e){return e instanceof RangeError?413:400;}
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==scoreId)return 422;
  const id=crypto.randomUUID();
  const search=searchText([meta.title,meta.artist,meta.credit,meta.videoId,meta.url].join(' '));
  const result=await db.batch([
    db.prepare(`INSERT INTO shared_scores(id,score_id,owner,searchable,metadata,bytes)
      SELECT ?1,?2,?3,?4,?5,?6 FROM score_usage
      WHERE bytes+?6<=104857600 AND files<10000
        AND EXISTS(SELECT 1 FROM members WHERE id=?3 AND disabled=0)
        AND (SELECT count(*)<?7 AND coalesce(sum(bytes),0)+?6<=?8 FROM shared_scores WHERE owner=?3)
      ON CONFLICT(score_id) DO NOTHING`)
      .bind(id,scoreId,owner,search,JSON.stringify(meta),bytes.length,maxMemberScores,maxMemberBytes),
    db.prepare('INSERT INTO score_files SELECT id,? FROM shared_scores WHERE id=?').bind(bytes.buffer,id)
  ]);
  if(result[0].meta.changes)return id;
  return await db.prepare('SELECT 1 FROM shared_scores WHERE score_id=?').bind(scoreId).first()?409:507;
}

export async function myScores(db:D1Database,owner:string){
  const {results}=await db.prepare(`SELECT id,score_id AS scoreId,bytes,hidden,metadata
    FROM shared_scores WHERE owner=? ORDER BY created_at DESC,id LIMIT ?`).bind(owner,maxMemberScores)
    .all<{metadata:string;hidden:number}>();
  return results.map(({metadata,hidden,...fields})=>({...JSON.parse(metadata),...fields,hidden:!!hidden}));
}
export async function getScore(db:D1Database,id:string,scoreId:string){
  const bytes=await db.prepare(`SELECT f.data FROM public_scores s JOIN score_files f ON s.id=f.publication
    WHERE s.id=? AND s.score_id=?`).bind(id,scoreId).first<ArrayBuffer>('data');
  return bytes?encodeScore(new Uint8Array(bytes)):undefined;
}
