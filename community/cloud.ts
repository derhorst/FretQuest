import {member,isOwner,type AuthEnv} from './auth.ts';
import {reserveDownload} from './cloud-budget.ts';
import {parseUpload} from './cloud-project.ts';
import {store,list,collect,visible,type Reply,type Storage} from './cloud-store.ts';
import {maxProject,maxOptions,textField} from '../src/sync/cloud-wire.ts';
import {isHash,readJson,validId} from '../src/sync/community-wire.ts';
import {terms,queryLimit} from '../src/sync/community-catalog.ts';

type Env=AuthEnv & Storage & {REQUESTS:RateLimit;WRITES:RateLimit};

export async function cloudRequest(request:Request,env:Env,headers:Record<string,string>){
  const reply:Reply=(value,status=200)=>new Response(JSON.stringify(value),{headers,status});
  const url=new URL(request.url),action=url.pathname.slice('/v1/cloud-'.length);
  if(url.search||!['upload','mine','search','get','remove','vote','report','reports','moderate','dismiss'].includes(action))return reply(null,404);
  if(request.method==='OPTIONS')return new Response(null,{headers,status:204});
  if(request.method!=='POST')return reply(null,405);
  const upload=action==='upload';
  if(request.headers.get('Content-Type')?.split(';')[0]!== (upload?'application/octet-stream':'application/json'))return reply(null,415);
  const db=env.DB;
  try{
    const key=request.headers.get('CF-Connecting-IP')??'local';
    if(!(await env.REQUESTS.limit({key})).success)return reply(null,429);
    const actor=request.headers.has('Authorization')?await member(request,db):undefined;
    if(!actor&&(!['search','get'].includes(action)||request.headers.has('Authorization')))return reply(null,401);
    // A timing-only installation can serve the original catalog without R2.
    // No project reads or mutations are safe until its bucket is bound.
    if(!env.SCORES)return reply(null,501);
    const user=actor?.id??'';
    const admin=!!actor&&actor.githubUntil>Date.now()/1000&&await isOwner(env,actor);
    if(['reports','moderate','dismiss'].includes(action)&&!admin)return reply(null,403);
    if(!['mine','search','get','reports'].includes(action)){
      if(!(await env.WRITES.limit({key:user})).success)return reply(null,429);
      await collect(env).catch(()=>{});
    }
    if(upload){
      const size=Number(request.headers.get('Content-Length'));
      if(!size||size>maxProject+maxOptions+4||request.headers.has('Content-Encoding'))return reply(null,413);
      const file=await parseUpload(await request.blob()).catch(()=>undefined);
      if(!file)return reply(null,400);
      const result=await store(env,user,file,reply);
      if(result.ok)await collect(env).catch(()=>{});
      return result;
    }
    const data=await readJson(request,8192).catch(()=>null);
    if(data?.version!==1)return reply(null,400);
    if(action==='search'||action==='mine'){
      const {query='',page=0,family}=data;
      if(typeof query!=='string'||query.length>queryLimit||!Number.isSafeInteger(page)||page<0||page>100000||
         (family!==undefined&&!validId(family)))return reply(null,400);
      const mine=action==='mine',words=mine?[]:terms(query);
      if(words.length>16)return reply(null,400);
      return reply({...await list(db,user,mine,words,page,family),admin});
    }
    if(action==='reports'){
      const rows=await db.prepare(`SELECT p.id,p.title,p.artist,p.credit,p.url,r.reason,r.created FROM project_reports r
        JOIN projects p ON r.project=p.id ORDER BY r.created LIMIT 50`).all();
      return reply(rows.results);
    }
    const {id,rating,reason}=data;
    if(!validId(id))return reply(null,400);
    if(action==='get'){
      const row=await db.prepare(`SELECT object_key,digest FROM projects p WHERE id=? AND ((${visible}) OR p.owner=?)`)
        .bind(id,user).first<{object_key:string;digest:string}>();
      if(!row)return reply(null,404);
      if(data.digest!==row.digest)return reply(null,409);
      if(!await reserveDownload(db))return reply({limit:'downloads'},429);
      const object=await env.SCORES.get(row.object_key);
      if(!object)return reply(null,404);
      return new Response(object.body,{headers:{...headers,'Content-Type':'application/octet-stream',
        'Content-Disposition':'attachment; filename="song.fretted"'}});
    }
    if(action==='remove'){
      if(!isHash(data.digest))return reply(null,400);
      const r=await db.prepare('DELETE FROM projects WHERE id=? AND owner=? AND digest=?').bind(id,user,data.digest).run();
      if(!r.meta.changes)return reply(null,404);
      await collect(env).catch(()=>{});
      return reply(true);
    }
    if(action==='dismiss'){
      await db.prepare('DELETE FROM project_reports WHERE project=?').bind(id).run();
      return reply(true);
    }
    if(action==='moderate'){
      if(!textField(reason,300))return reply(null,400);
      const result=await db.batch([
        db.prepare('INSERT INTO project_removals SELECT id,?,?,unixepoch() FROM projects WHERE id=? AND public=1').bind(user,reason,id),
        db.prepare('DELETE FROM projects WHERE id=? AND public=1').bind(id)
      ]);
      if(!result[1].meta.changes)return reply(null,404);
      await collect(env).catch(()=>{});
      return reply(true);
    }
    const owner=await db.prepare(`SELECT owner FROM projects p WHERE id=? AND ${visible}`).bind(id).first('owner');
    if(!owner)return reply(null,404);
    if(owner===user)return reply(null,403);
    if(action==='vote'){
      if(![-1,0,1].includes(rating))return reply(null,400);
      if(rating)await db.prepare('INSERT OR REPLACE INTO project_votes VALUES(?,?,?)').bind(id,user,rating).run();
      else await db.prepare('DELETE FROM project_votes WHERE project=? AND voter=?').bind(id,user).run();
    }else{
      if(!textField(reason,300))return reply(null,400);
      await db.prepare('INSERT OR REPLACE INTO project_reports VALUES(?,?,?,unixepoch())').bind(id,user,reason).run();
    }
    return reply(true);
  }catch{return reply(null,503);}
}
