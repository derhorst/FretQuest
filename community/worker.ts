import {isHash,isRecording,maxRequest,maxResponse,pair,submission,readJson,validId} from '../src/sync/community-wire.ts';
import {scoreRequestLimit} from '../src/sync/score-wire.ts';
import {getScore,myScores,publishScore} from './scores.ts';
import {tabSource} from '../src/sync/tab-source.ts';
import {isVideoId,maxRelatedVideos} from '../src/sync/video-id.ts';
import {validPrint,publicName,queryLimit,terms} from '../src/sync/community-catalog.ts';
import {find,listProposals,nameFields,searchCatalog,sources,submit} from './proposals.ts';
import {timingIssue} from '../src/sync/community-rating.ts';
import {isProvider,providers,validCursor} from '../src/sync/community-account.ts';
import {beginLogin,configured,finishLogin,isOwner,issueSession,member,type AuthEnv} from './auth.ts';
import {adminViews,adminActions,reasonLimit,searchLimit} from '../src/sync/admin-types.ts';
import {adminList,adminChange} from './administration.ts';

interface Env extends AuthEnv {
  APP_ORIGINS:string;
  REQUESTS:RateLimit;
  WRITES:RateLimit;
}

const fields={
  'score-share':['scoreId','meta','data','confirmed'],'score-get':['id','scoreId'],'score-mine':[],'score-withdraw':['id'],
  find:['scoreId','recordingId','id'],
  submit:['scoreId','recordingId','duration','anchors','tabUrl','listing','print'],
  fingerprint:['id','scoreId','print'],search:['query','page'],listing:['id','listing'],
  sources:['recordingId'],source:['id','tabUrl'],
  video:['id','videoId','remove'],
  'admin-list':['view','query','page'],'admin-change':['action','id','reason'],
  vote:['id','rating'],withdraw:['id'],
  providers:[],login:['provider','challenge'],exchange:['provider','state','code','verifier'],
  key:[],logout:[],mine:['cursor']
};
type Action=keyof typeof fields;
const anchorKeys=['bar','seconds','confidence','scoreOrigin','uncertain'];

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
    const limit=action==='score-share'?scoreRequestLimit:maxRequest;
    if(Number(request.headers.get('Content-Length'))>limit)return reply(null,413);

    try {
      const key=request.headers.get('CF-Connecting-IP')??'local';
      if(!(await env.REQUESTS.limit({key})).success)return reply(null,429);
      const db=env.DB;
      const needsMember=!['score-get','find','sources','search','providers','login','exchange'].includes(action);
      const actor=needsMember?await member(request,db):undefined;
      if(needsMember&&!actor)return reply(null,401);
      const author=actor?.id;
      if(action==='admin-list'||action==='admin-change'){
        if(!actor||!await isOwner(env,actor)||actor.githubUntil<=Date.now()/1000)return reply(null,403);
      }
      if(!['score-get','find','sources','search','providers','mine','score-mine','logout','admin-list'].includes(action)&&
        !(await env.WRITES.limit({key:author??'login:'+key})).success)return reply(null,429);

      let data;
      try{data=await readJson(request,limit);}
      catch(error){return reply(null,error instanceof RangeError?413:400);}
      const allowed:string[]=fields[action];
      if(data?.version!==1||Object.keys(data).some(k=>k!=='version'&&!allowed.includes(k)))return reply(null,400);
      if(action==='score-share'){
        const result=await publishScore(db,author!,data);
        return typeof result==='number'?reply(null,result):reply(result,201);
      }
      if(action==='score-mine')return reply(await myScores(db,author!));
      if(action==='score-get'){
        if(!validId(data.id)||!isHash(data.scoreId))return reply(null,400);
        const file=await getScore(db,data.id,data.scoreId);
        return file?reply(file):reply(null,404);
      }
      if(action==='providers')return reply(providers.filter(p=>configured(env,p)));
      if(action==='login'){
        if(!isProvider(data.provider)||typeof data.challenge!=='string'||!/^[\w-]{43}$/.test(data.challenge))return reply(null,400);
        if(!configured(env,data.provider))return reply(null,409);
        return reply(await beginLogin(env,origin,data.provider,data.challenge));
      }
      if(action==='exchange'){
        const session=await finishLogin(env,origin,data);
        return session?reply(session):reply(null,401);
      }
      if(action==='key')return actor?.session===0?reply(await issueSession(db,actor.id,'key')):reply(null,401);
      if(action==='logout'){
        if(actor?.session)await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(actor.hash).run();
        return reply(true);
      }
      if(action==='mine'){
        if(data.cursor!==undefined&&!validCursor(data.cursor))return reply(null,400);
        const page=await listProposals(db,author!,data.cursor);
        return reply(await isOwner(env,actor!)?{...page,admin:true}:page);
      }
      if(action==='admin-list'){
        const {view,query='',page=0}=data;
        if(!adminViews.includes(view)||typeof query!=='string'||query.length>searchLimit||
          !Number.isSafeInteger(page)||page<0||page>1000000)return reply(null,400);
        return reply(await adminList(db,actor!,view,query.trim(),page));
      }
      if(action==='admin-change'){
        const {action:change,id,reason}=data;
        if(!adminActions.includes(change)||!validId(id)||typeof reason!=='string'||
          !reason.trim()||reason.length>reasonLimit||/[\x00-\x1f\x7f]/.test(reason))return reply(null,400);
        return await adminChange(db,actor!,change,id,reason.trim())?reply(true):reply(null,409);
      }
      if(action==='search'){
        const {query,page=0}=data;
        if(typeof query!=='string'||query.length>queryLimit||!Number.isSafeInteger(page)||page<0||page>100000)return reply(null,400);
        const words=terms(query);
        if((query.trim()&&!words.length)||words.length>16)return reply(null,400);
        return reply(await searchCatalog(db,words,page));
      }
      if(action==='sources'){
        if(!isRecording(data.recordingId))return reply(null,400);
        return reply(await sources(db,data.recordingId));
      }
      if(action==='find'){
        let source;
        try{source=pair(data);}catch{return reply(null,400);}
        if(data.id!==undefined&&!validId(data.id))return reply(null,400);
        return reply(await find(db,source,data.id));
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
        if(timingIssue(proposal.anchors,proposal.duration))return reply(null,422);
        const url=tabSource(data.tabUrl);
        if(data.tabUrl!==undefined&&!url)return reply(null,400);
        const listing=publicName(data.listing);
        if(data.listing!==undefined&&!listing)return reply(null,400);
        if(data.print!==undefined&&!validPrint(data.print))return reply(null,400);
        const id=await submit(db,author!,proposal,url,listing,data.print);
        return id?reply(id,201):reply(null,409);
      }

      if(!validId(data.id))return reply(null,400);
      let stmt:D1PreparedStatement;
      if(action==='score-withdraw'){
        stmt=db.prepare('DELETE FROM shared_scores WHERE id=? AND owner=?').bind(data.id,author);
      }else if(action==='fingerprint'){
        if(!validPrint(data.print)||typeof data.scoreId!=='string')return reply(null,400);
        stmt=db.prepare(`INSERT OR IGNORE INTO proposal_fingerprints
          SELECT id,?,?,? FROM community_visible WHERE id=? AND author_id=? AND score_id=?`)
          .bind(data.print.contentId,data.print.gridId,data.print.track,data.id,author,data.scoreId);
      }else if(action==='listing'){
        const listing=publicName(data.listing);
        if(data.listing!==null&&!listing)return reply(null,400);
        stmt=db.prepare(`UPDATE proposals SET public_title=?,public_artist=?,search_name=?
          WHERE id=? AND author_id=? AND id IN (SELECT id FROM community_visible WHERE id=?)`)
          .bind(...nameFields(listing),data.id,author,data.id);
      }else if(action==='video'){
        if(!isVideoId(data.videoId)||typeof data.remove!=='boolean')return reply(null,400);
        if(data.remove){
          stmt=db.prepare(`DELETE FROM proposal_videos WHERE proposal_id=? AND video_id=?
            AND proposal_id IN (SELECT id FROM proposals WHERE id=? AND author_id=?)`)
            .bind(data.id,data.videoId,data.id,author);
        }else{
          stmt=db.prepare(`INSERT OR IGNORE INTO proposal_videos(proposal_id,video_id)
            SELECT id,? FROM community_visible WHERE id=? AND author_id=? AND recording_id<>?
            AND (SELECT count(*) FROM proposal_videos WHERE proposal_id=?)<?`)
            .bind(data.videoId,data.id,author,'youtube.'+data.videoId,data.id,maxRelatedVideos);
        }
      }else if(action==='source'){
        const url=tabSource(data.tabUrl);
        if(data.tabUrl!==null&&!url)return reply(null,400);
        stmt=db.prepare(`UPDATE proposals SET tab_url=? WHERE id=? AND author_id=?
          AND id IN (SELECT id FROM community_visible WHERE id=?)`).bind(url??null,data.id,author,data.id);
      }else if(action==='vote'){
        if(data.rating!==1&&data.rating!==-1)return reply(null,400);
        stmt=db.prepare(`INSERT INTO votes(proposal_id,voter_id,rating)
          SELECT id,?,? FROM community_visible WHERE id=? AND author_id<>?
          ON CONFLICT(proposal_id,voter_id) DO UPDATE SET rating=excluded.rating`)
          .bind(author,data.rating,data.id,author);
      }else if(action==='withdraw'){
        stmt=db.prepare("UPDATE proposals SET status='revoked' WHERE id=? AND author_id=? AND status<>'revoked'")
          .bind(data.id,author);
      }else return reply(null,404);
      const result=await stmt.run();
      return result.meta.changes?reply(true):reply(null,404);
    }catch{
      // Do not echo SQL, credentials, identifiers or raw payloads.
      return reply(null,503);
    }
  }
} satisfies ExportedHandler<Env>;
