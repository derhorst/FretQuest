import {maxRequest,maxResponse,pair,submission,readJson,reportReasons,validId} from '../src/sync/community-wire.ts';

interface Env {
  DB:D1Database;
  APP_ORIGINS:string;
  REQUESTS:RateLimit;
  WRITES:RateLimit;
}

const fields={
  find:['scoreId','recordingId'],
  submit:['scoreId','recordingId','duration','anchors'],
  vote:['id','rating'],report:['id','reason'],withdraw:['id']
};
type Action=keyof typeof fields;
type Row={id:string;duration:number;anchors:string;up:number;down:number};
const anchorKeys=['bar','seconds','confidence','scoreOrigin','uncertain'];

async function member(request:Request,db:D1Database){
  const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization')??'')?.[1];
  if(!token)return;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  return db.prepare('SELECT id FROM members WHERE token_hash=? AND disabled=0').bind(hash).first<string>('id');
}

async function find(db:D1Database,source:ReturnType<typeof pair>){
  const rows=await db.prepare(`
    SELECT p.id,p.duration,p.anchors,
      (SELECT COUNT(*) FROM votes WHERE proposal_id=p.id AND rating=1) AS up,
      (SELECT COUNT(*) FROM votes WHERE proposal_id=p.id AND rating=-1) AS down
    FROM proposals p WHERE score_id=? AND recording_id=? AND status='published' AND version=1
      AND length(p.anchors)<=?
    ORDER BY created_at DESC, rowid DESC LIMIT 10`).bind(source.scoreId,source.recordingId,maxRequest).all<Row>();
  return rows.results.flatMap(({id,duration,anchors,up,down})=>{
    try{
      if(!validId(id))return [];
      return [{...submission({...source,duration,anchors:JSON.parse(anchors)}),id,up,down}];
    }catch{return [];}
  });
}

async function submit(db:D1Database,author:string,proposal:ReturnType<typeof submission>){
  const {scoreId,recordingId,duration,anchors}=proposal;
  const id=crypto.randomUUID();
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO arrangements(score_id) VALUES (?)').bind(scoreId),
    db.prepare('INSERT OR IGNORE INTO recordings(id) VALUES (?)').bind(recordingId),
    db.prepare(`INSERT INTO proposals
      (id,score_id,recording_id,author_id,version,duration,anchors,previous_id)
      VALUES (?,?,?,?,1,?,?,(SELECT id FROM proposals WHERE score_id=? AND recording_id=?
        AND author_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1))`)
      .bind(id,scoreId,recordingId,author,duration,JSON.stringify(anchors),scoreId,recordingId,author)
  ]);
  return id;
}

export default {
  async fetch(request:Request,env:Env):Promise<Response>{
    const origin=request.headers.get('Origin');
    if(!origin||!env.APP_ORIGINS.split(',').map(s=>s.trim()).includes(origin))return new Response(null,{status:403});
    const headers={
      'Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'no-store',
      'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization',
      'Content-Type':'application/json','X-Content-Type-Options':'nosniff'
    };
    const reply=(value:unknown,status=200)=>{
      const data=JSON.stringify(value);
      if(data.length>maxResponse)return new Response('null',{headers,status:500});
      return new Response(data,{status,headers});
    };
    const url=new URL(request.url);
    const action=url.pathname.split('/')[2] as Action;
    if(url.search||!Object.hasOwn(fields,action)||url.pathname!=='/v1/'+action)return reply(null,404);
    if(request.method==='OPTIONS')return new Response(null,{headers,status:204});
    if(request.method!=='POST')return reply(null,405);
    if(request.headers.get('Content-Type')?.split(';')[0].trim()!=='application/json')return reply(null,415);
    if(Number(request.headers.get('Content-Length'))>maxRequest)return reply(null,413);

    try {
      const key=request.headers.get('CF-Connecting-IP')??'local';
      if(!(await env.REQUESTS.limit({key})).success)return reply(null,429);
      const db=env.DB;
      const author=action==='find'?null:await member(request,db);
      if(action!=='find'&&!author)return reply(null,401);
      if(author&&!(await env.WRITES.limit({key:author})).success)return reply(null,429);

      let data;
      try{data=await readJson(request,maxRequest);}
      catch(error){return reply(null,error instanceof RangeError?413:400);}
      if(data?.version!==1||Object.keys(data).some(k=>k!=='version'&&!fields[action].includes(k)))return reply(null,400);
      if(action==='find'){
        let source;
        try{source=pair(data);}catch{return reply(null,400);}
        return reply(await find(db,source));
      }
      if(action==='submit'){
        let proposal;
        try{
          proposal=submission(data);
          for(const a of data.anchors){
            if(Object.keys(a).some(k=>!anchorKeys.includes(k))||
              (a.uncertain!==undefined&&typeof a.uncertain!=='boolean'))return reply(null,400);
          }
        }catch{return reply(null,400);}
        if(JSON.stringify(proposal).length>maxRequest)return reply(null,413);
        return reply(await submit(db,author!,proposal),201);
      }

      if(!validId(data.id))return reply(null,400);
      let stmt:D1PreparedStatement;
      if(action==='vote'){
        if(data.rating!==1&&data.rating!==-1)return reply(null,400);
        stmt=db.prepare(`INSERT INTO votes(proposal_id,voter_id,rating)
          SELECT id,?,? FROM proposals WHERE id=? AND status='published' AND author_id<>?
          ON CONFLICT(proposal_id,voter_id) DO UPDATE SET rating=excluded.rating`)
          .bind(author,data.rating,data.id,author);
      }else if(action==='report'){
        if(!reportReasons.includes(data.reason))return reply(null,400);
        stmt=db.prepare(`INSERT INTO reports(proposal_id,reporter_id,reason)
          SELECT id,?,? FROM proposals WHERE id=? AND status='published'
          ON CONFLICT(proposal_id,reporter_id) DO UPDATE SET reason=excluded.reason`)
          .bind(author,data.reason,data.id);
      }else{
        stmt=db.prepare("UPDATE proposals SET status='revoked' WHERE id=? AND author_id=? AND status<>'revoked'")
          .bind(data.id,author);
      }
      const result=await stmt.run();
      return result.meta.changes?reply(true):reply(null,404);
    }catch{
      // Do not echo SQL, credentials, identifiers or raw payloads.
      return reply(null,503);
    }
  }
} satisfies ExportedHandler<Env>;
