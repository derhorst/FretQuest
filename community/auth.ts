import {authorize,challenge,isProvider,randomToken,sessionLifetime,type Provider,type Session} from '../src/sync/community-account.ts';
import {isHash,readJson} from '../src/sync/community-wire.ts';

export interface AuthEnv {
  DB:D1Database;
  APP_PATH:string;
  ADMIN_GITHUB_ID?:string;
  GITHUB_CLIENT_ID?:string;
  GITHUB_CLIENT_SECRET?:string;
  GOOGLE_CLIENT_ID?:string;
  GOOGLE_CLIENT_SECRET?:string;
}

function credentials(env:AuthEnv,provider:Provider){
  return provider==='github'?[env.GITHUB_CLIENT_ID,env.GITHUB_CLIENT_SECRET]:
    [env.GOOGLE_CLIENT_ID,env.GOOGLE_CLIENT_SECRET];
}
export function configured(env:AuthEnv,provider:Provider){
  return credentials(env,provider).every(value=>!!value?.trim());
}

// The origin was matched against APP_ORIGINS. Never take a redirect URI from the request body.
function redirect(env:AuthEnv,origin:string,provider:Provider){
  return origin+env.APP_PATH+'oauth-'+provider+'.html';
}
async function digest(text:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}

export async function beginLogin(env:AuthEnv,origin:string,provider:Provider,pkce:string){
  const state=randomToken();
  const url=new URL(authorize[provider]);
  url.search=new URLSearchParams({
    client_id:credentials(env,provider)[0]!,redirect_uri:redirect(env,origin,provider),
    response_type:'code',state,code_challenge:pkce,code_challenge_method:'S256',
    ...(provider==='google'?{scope:'openid',prompt:'select_account'}:{scope:''})
  }).toString();
  const db=env.DB;
  await db.batch([
    db.prepare('DELETE FROM login_attempts WHERE expires_at<=unixepoch()'),
    db.prepare('INSERT INTO login_attempts VALUES(?,?,?,?,unixepoch()+300)')
      .bind(await digest(state),provider,origin,pkce)
  ]);
  return {state,url:url.href};
}

// Only accept a provider identity fetched with the access token obtained directly
// from that provider. Never use an email address or a client-supplied profile.
export async function resolveSubject(env:AuthEnv,origin:string,provider:Provider,code:string,
  verifier:string,send=fetch):Promise<string|undefined>{
  const github=provider==='github';
  const [id,secret]=credentials(env,provider);
  const headers={Accept:'application/json','User-Agent':'Fretted-Community'};
  const options={redirect:'error' as const,signal:AbortSignal.timeout(8000)};
  const result=await send(github?'https://github.com/login/oauth/access_token':'https://oauth2.googleapis.com/token',{
    ...options,method:'POST',headers,body:new URLSearchParams({
      code,grant_type:'authorization_code',client_id:id!,client_secret:secret!,
      redirect_uri:redirect(env,origin,provider),code_verifier:verifier
    })
  });
  if(!result.ok)return;
  const token=await readJson(result,32768);
  if(token.error||typeof token.access_token!=='string'||!token.access_token||
     token.token_type?.toLowerCase()!=='bearer')return;
  const response=await send(github?'https://api.github.com/user':'https://openidconnect.googleapis.com/v1/userinfo',{
    ...options,headers:{...headers,Authorization:'Bearer '+token.access_token}
  });
  if(!response.ok)return;
  const profile=await readJson(response,65536);
  if(github)return Number.isSafeInteger(profile.id)&&profile.id>0?String(profile.id):undefined;
  return typeof profile.sub==='string'&&profile.sub.length>0&&profile.sub.length<=255?profile.sub:undefined;
}

export async function finishLogin(env:AuthEnv,origin:string,data:{
  state:string;provider:Provider;verifier:string;code:string
},send=fetch){
  const {provider,code,state,verifier}=data;
  if(!isProvider(provider)||!configured(env,provider)||!isHash(state)||!isHash(verifier)||
    typeof code!=='string'||!code||code.length>4096)return;
  const db=env.DB;
  const attempt=await db.prepare(`DELETE FROM login_attempts WHERE state_hash=? AND provider=?
    AND origin=? AND challenge=? AND expires_at>unixepoch() RETURNING provider`)
    .bind(await digest(state),provider,origin,await challenge(verifier)).first();
  if(!attempt)return;
  const sub=await resolveSubject(env,origin,provider,code,verifier,send);
  if(!sub)return;
  const identity=await digest(provider+':'+sub);
  // OAuth members have no usable legacy key. Concurrent first logins converge on the same row.
  await db.prepare(`INSERT INTO members(id,token_hash,subject_hash) VALUES(?,lower(hex(randomblob(32))),?)
    ON CONFLICT(subject_hash) DO NOTHING`).bind(crypto.randomUUID(),identity).run();
  const id=await db.prepare('SELECT id FROM members WHERE subject_hash=? AND disabled=0').bind(identity).first<string>('id');
  if(id)return issueSession(db,id,provider);
}

export async function issueSession(db:D1Database,id:string,provider:Session['provider']):Promise<Session>{
  const token=randomToken();
  const expiresAt=Math.floor(Date.now()/1000)+sessionLifetime;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at<=unixepoch()'),
    db.prepare(`INSERT INTO sessions(token_hash,member_id,expires_at,github_until)
      VALUES(?,?,?,CASE WHEN ?='github' THEN unixepoch()+900 ELSE 0 END)`)
      .bind(await digest(token),id,expiresAt,provider)
  ]);
  return {token,provider,expiresAt};
}

export async function member(request:Request,db:D1Database){
  const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization')??'')?.[1];
  if(!token)return;
  const hash=await digest(token);
  const actor=await db.prepare(`SELECT m.id,1 AS session,m.subject_hash AS subject,s.github_until AS githubUntil
    FROM sessions s JOIN members m ON m.id=s.member_id
    WHERE s.token_hash=? AND s.expires_at>unixepoch() AND m.disabled=0
    UNION ALL SELECT id,0 AS session,NULL AS subject,0 AS githubUntil FROM members
      WHERE token_hash=? AND subject_hash IS NULL AND disabled=0`)
    .bind(hash,hash).first<{id:string;session:number;subject:string|null;githubUntil:number}>();
  if(actor)return {...actor,hash};
}

export type Actor=NonNullable<Awaited<ReturnType<typeof member>>>;

// Only the subject returned by GitHub at exchange time identifies the owner.
export async function isOwner(env:AuthEnv,actor:Actor){
  const id=env.ADMIN_GITHUB_ID;
  return typeof id==='string'&&/^[1-9]\d{0,15}$/.test(id)&&Number.isSafeInteger(Number(id))&&configured(env,'github')&&actor.session===1&&
    actor.githubUntil>0&&actor.subject===await digest('github:'+id);
}
