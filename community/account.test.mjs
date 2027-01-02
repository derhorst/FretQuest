import {test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createTestHarness} from 'wrangler';
import {finishLogin,isOwner} from './auth.ts';
import {challenge,randomToken,pageSize,contributions} from '../src/sync/community-account.ts';

const ownerId=739201;
const secrets={
  ADMIN_GITHUB_ID:String(ownerId),
  GITHUB_CLIENT_ID:'git-id',GITHUB_CLIENT_SECRET:'git-secret',
  GOOGLE_CLIENT_ID:'google-id',GOOGLE_CLIENT_SECRET:'google-secret'
};
let server;
const origin='https://derhorst.github.io';
const pair={scoreId:'a'.repeat(64),recordingId:'b'.repeat(64)};
const proposal={...pair,duration:12,anchors:[{bar:0,seconds:0},{bar:4,seconds:11}]};
const hash=s=>createHash('sha256').update(s).digest('hex');
let db,env;
beforeEach(async()=>{
  server=createTestHarness({workers:[{configPath:'./wrangler.jsonc',env:'production',secrets}]});
  await server.listen();
  const worker=server.getWorker();
  await worker.applyD1Migrations('DB');
  db=(await worker.getEnv()).DB;
  env={...secrets,DB:db,APP_PATH:'/Fretted/'};
});
afterEach(()=>server.close());

async function post(action,data={},token,status=200){
  const headers={Origin:origin,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await server.fetch('/v1/'+action,{method:'POST',headers,body:JSON.stringify({version:1,...data})});
  assert.equal(response.status,status,action+' returned '+response.status);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  return response.json();
}

async function start(provider){
  const verifier=randomToken();
  const pkce=await challenge(verifier);
  const {url,state}=await post('login',{provider,challenge:pkce});
  const github=provider==='github';
  const dest=new URL(url);
  assert.equal(dest.origin,github?'https://github.com':'https://accounts.google.com');
  assert.equal(dest.searchParams.get('redirect_uri'),origin+'/Fretted/oauth-'+provider+'.html');
  assert.equal(dest.searchParams.get('code_challenge'),pkce);
  assert.equal(dest.searchParams.get('code_challenge_method'),'S256');
  assert.equal(dest.searchParams.get('state'),state);
  assert.equal(dest.searchParams.get('scope'),github?'':'openid');
  assert.ok(!url.includes(verifier)&&!url.includes('secret'));
  return {state,verifier,provider,code:'test-code'};
}

function exchange(data,subject=123){
  const github=data.provider==='github';
  return finishLogin(env,origin,data,async(url,init)=>{
    assert.equal(init.redirect,'error');
    if(init.method==='POST'){
      assert.equal(url,github?'https://github.com/login/oauth/access_token':'https://oauth2.googleapis.com/token');
      assert.equal(init.body.get('client_secret'),github?'git-secret':'google-secret');
      assert.equal(init.body.get('code_verifier'),data.verifier);
      assert.equal(init.body.get('redirect_uri'),origin+'/Fretted/oauth-'+data.provider+'.html');
      return Response.json({token_type:'Bearer',access_token:'provider-only'});
    }
    assert.equal(init.headers.Authorization,'Bearer provider-only');
    assert.equal(url,github?'https://api.github.com/user':'https://openidconnect.googleapis.com/v1/userinfo');
    return Response.json(github?{id:subject}:{sub:String(subject)});
  });
}

test('login binds the provider, origin and PKCE verifier to a single expiring state',async()=>{
  assert.deepEqual(await post('providers'),['github','google']);
  await post('login',{provider:'other',challenge:'a'.repeat(43)},null,400);
  const data=await start('github');
  await post('exchange',{...data,verifier:randomToken()},null,401);
  assert.equal(await finishLogin(env,'https://other.invalid',data,assert.fail),undefined);
  assert.equal(await finishLogin(env,origin,{...data,provider:'google'},assert.fail),undefined);
  const account=await exchange(data);
  assert.deepEqual(Object.keys(account).sort(),['expiresAt','provider','token']);
  assert.equal(account.provider,'github');
  assert.equal(await finishLogin(env,origin,data,assert.fail),undefined);
  const expired=await start('google');
  await db.prepare('UPDATE login_attempts SET expires_at=1').run();
  assert.equal(await finishLogin(env,origin,expired,assert.fail),undefined);
});

test('returning users retain their contributions, different issuers and users cannot see them',async()=>{
  const first=await exchange(await start('github'));
  const id=await post('submit',proposal,first.token,201);
  const second=await exchange(await start('github'));
  const google=await exchange(await start('google'));
  const other=await exchange(await start('github'),456);
  for(const s of [google,other]){
    assert.deepEqual(await post('mine',{},s.token),{items:[],more:false});
    await post('withdraw',{id},s.token,404);
  }
  await post('mine',{},null,401);
  await post('mine',{author_id:'someone'},second.token,400);
  await post('mine',{cursor:{id:'x'}},second.token,400);
  const mine=contributions(await post('mine',{},second.token));
  assert.deepEqual(mine.items,[{...pair,id,duration:12,markers:2,up:0,down:0,status:'published',standing:'new',tabUrl:null,createdAt:mine.items[0].createdAt}]);
  assert.equal((await post('find',pair))[0].id,id);
  await post('vote',{id,rating:1},google.token);
  const published=await post('mine',{},second.token);
  assert.equal(published.items[0].up,1);
  assert.equal(published.items[0].status,'published');
  await post('withdraw',{id},second.token);
  assert.equal((await post('mine',{},first.token)).items[0].status,'revoked');
  await post('logout',{},first.token);
  await post('mine',{},first.token,401);
  await post('mine',{},second.token);
  await db.prepare('UPDATE sessions SET expires_at=0 WHERE token_hash=?').bind(hash(second.token)).run();
  await post('mine',{},second.token,401);
});

test('a legacy key creates a revocable session, tied timestamps paginate and disabled accounts lose access',async()=>{
  const key=randomToken();
  await db.prepare("INSERT INTO members(id,token_hash) VALUES('legacy',?)").bind(hash(key)).run();
  const {token}=await post('key',{},key);
  assert.notEqual(key,token);
  await post('key',{},token,401);
  await post('submit',proposal,token,201);
  await db.batch(Array.from({length:pageSize},(_,i)=>db.prepare(`INSERT INTO proposals
    (id,score_id,recording_id,author_id,version,duration,anchors,status,created_at)
    VALUES (?,?,?,'legacy',1,12,?,'hidden',1)`).bind('a'+i,pair.scoreId,pair.recordingId,JSON.stringify(proposal.anchors))));
  const page=contributions(await post('mine',{},token));
  assert.equal(page.items.length,pageSize);
  assert.equal(page.more,true);
  const {createdAt,id}=page.items.at(-1);
  const last=contributions(await post('mine',{cursor:{createdAt,id}},token));
  assert.equal(last.more,false);
  assert.equal(last.items.length,1);
  assert.equal(last.items[0].status,'hidden');
  assert.ok(!page.items.some(item=>item.id===last.items[0].id));
  await db.prepare("UPDATE members SET disabled=1 WHERE id='legacy'").run();
  await post('mine',{},token,401);
  await post('key',{},key,401);
});

test('invalid sources cannot publish markers or create public links',async()=>{
  const key=randomToken();
  await db.prepare("INSERT INTO members(id,token_hash) VALUES('test-source',?)").bind(hash(key)).run();
  for(const tabUrl of ['javascript:alert(1)','http://localhost','https://127.0.0.1/song','https://a:b@tabs.example.org/']){
    await post('submit',{...proposal,tabUrl},key,400);
  }
  assert.deepEqual(await post('find',pair),[]);
  assert.deepEqual(await post('sources',{recordingId:pair.recordingId}),[]);
});

test('optional public tab links follow the recording, owner, ratings and withdrawal',async()=>{
  const keys=['source-author','source-voter','user-a','user-b'].map(()=>randomToken());
  for(const [i,key] of keys.entries()){
    await db.prepare('INSERT INTO members(id,token_hash) VALUES(?,?)').bind('links-'+i,hash(key)).run();
  }
  const [owner,other]=keys;
  const tabUrl='https://tabs.example.org/artist/title?version=2';
  const record={version:1,recordingId:'youtube.QA123456789'};
  const data={...proposal,...record,tabUrl};
  const id=await post('submit',data,owner,201);
  assert.equal((await post('find',{...record,scoreId:pair.scoreId}))[0].tabUrl,tabUrl);
  const links=await post('sources',record);
  assert.deepEqual(links,[{scoreId:pair.scoreId,tabUrl,up:0,down:0,standing:'new'}]);
  assert.deepEqual(await post('sources',{...record,recordingId:pair.recordingId}),[]);
  await post('sources',{...record,title:'secret'},null,400);
  await post('source',{version:1,id,tabUrl:null},other,404);
  await post('source',{version:1,id,tabUrl:'data:text/html,test'},owner,400);
  await post('source',{version:1,id,tabUrl:null},owner);
  assert.deepEqual(await post('sources',record),[]);
  await post('source',{version:1,id,tabUrl},owner);
  assert.equal((await post('mine',{},owner)).items[0].tabUrl,tabUrl);
  const otherId=await post('submit',{...data,scoreId:'c'.repeat(64)},other,201);
  assert.equal((await post('sources',record)).length,1);
  await post('withdraw',{id:otherId},other);
  for(const key of keys.slice(1))await post('vote',{id,rating:-1},key);
  assert.deepEqual(await post('sources',record),[]);
  await post('source',{id,tabUrl},owner,404);
  await post('withdraw',{id},owner);
  await post('submit',data,owner,409);
  const revised=await post('submit',{...data,anchors:[{bar:0,seconds:0},{bar:4,seconds:10}]},owner,201);
  assert.equal((await post('sources',record)).length,1);
  await post('withdraw',{id:revised},owner);
  assert.deepEqual(await post('sources',record),[]);
});

test('related videos can find a tab but never inherit markers for another recording',async()=>{
  const keys=[randomToken(),randomToken()];
  for(const [i,key] of keys.entries()){
    await db.prepare('INSERT INTO members(id,token_hash) VALUES(?,?)').bind('video-'+i,hash(key)).run();
  }
  const [owner,other]=keys;
  const tabUrl='https://tabs.example.org/score';
  const id=await post('submit',{...proposal,tabUrl},owner,201);
  const a='abc_123-XYZ',b='abcdefghijk';
  const update=(videoId,remove=false)=>({id,videoId,remove});
  const youtube={recordingId:'youtube.'+a};
  await post('video',update('https://youtu.be/'+a),owner,400);
  await post('video',update(a),other,404);
  await post('video',update(a),owner);
  await post('video',update(a),owner,404);
  await post('video',update(b),owner);
  assert.deepEqual((await post('mine',{},owner)).items[0].videoIds.sort(),[a,b].sort());
  assert.deepEqual((await post('find',pair))[0].videoIds.sort(),[a,b].sort());
  assert.deepEqual(await post('find',{...pair,...youtube}),[]);
  const related=await post('sources',youtube);
  assert.equal(related.length,1);
  assert.equal(related[0].related,true);
  assert.equal(related[0].tabUrl,tabUrl);
  const direct=await post('submit',{...proposal,...youtube,tabUrl},other,201);
  await post('video',{...update(a),id:direct},other,404);
  const exact=await post('sources',youtube);
  assert.equal(exact.length,1);
  assert.ok(!exact[0].related);
  await post('withdraw',{id:direct},other);
  await post('video',update(a,true),other,404);
  await post('video',update(a,true),owner);
  assert.deepEqual(await post('sources',youtube),[]);
  assert.deepEqual((await post('find',pair))[0].videoIds,[b]);
  await post('withdraw',{id},owner);
  assert.deepEqual(await post('sources',{recordingId:'youtube.'+b}),[]);
  await post('video',update(a),owner,404);
});

const adminView={view:'members'};
const block={action:'block',id:'legacy',reason:'Repeated spam'};
test('a fresh installation has no default owner and changing the configured ID takes effect immediately',async()=>{
  const actor={session:1,subject:hash('github:'+ownerId),githubUntil:Math.floor(Date.now()/1000)+600};
  for(const ADMIN_GITHUB_ID of [undefined,'','0','github:123','123,456','-2','9e10',String(ownerId+1)]){
    assert.equal(await isOwner({...secrets,ADMIN_GITHUB_ID},actor),false);
  }
  assert.equal(await isOwner(secrets,actor),true);
  assert.equal(await isOwner({...secrets,GITHUB_CLIENT_SECRET:undefined},actor),false);
});
test('admin access requires a fresh session for the configured GitHub subject',async()=>{
  const key=randomToken();
  await db.prepare("INSERT INTO members(id,token_hash) VALUES('legacy',?)").bind(hash(key)).run();
  const legacy=await post('key',{},key);
  const google=await exchange(await start('google'),ownerId);
  const github=await exchange(await start('github'),ownerId+1);
  const owner=await exchange(await start('github'),ownerId);
  const read=(token,status)=>post('admin-list',adminView,token,status);
  await read(null,401);
  await post('admin-change',block,null,401);
  for(const token of [key,legacy.token,google.token,github.token]){
    await read(token,403);
    await post('admin-change',block,token,403);
    assert.ok(!(await post('mine',{},token)).admin);
  }
  await post('admin-change',{...block,admin:true},github.token,403);
  const page=await read(owner.token,200);
  assert.equal(page.items.length,4);
  assert.deepEqual(page.storage,{active:true,bytes:0,capacity:7500000000,uploads:0,uploadLimit:1000,downloads:0,downloadLimit:20000});
  assert.ok(page.until<=Date.now()/1000+900);
  assert.ok(page.items.every(item=>Object.keys(item).sort().join(',')==='blocked,count,id,self'));
  assert.equal((await post('mine',{},owner.token)).admin,true);
  const self=page.items.find(m=>m.self);
  await post('admin-change',{...block,id:self.id},owner.token,409);
  await post('admin-change',{...block,action:'invite'},owner.token,400);
  await post('admin-change',{...block,reason:' '},owner.token,400);
  await post('admin-list',{view:'members',admin:true},owner.token,400);
  await post('admin-list',{view:'secrets'},owner.token,400);
  await db.prepare('UPDATE sessions SET github_until=1 WHERE token_hash=?').bind(hash(owner.token)).run();
  await read(owner.token,403);
  await post('admin-change',block,owner.token,403);
  await post('mine',{},owner.token);
  await post('logout',{},owner.token);
  await read(owner.token,401);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM admin_events').first('n'),0);
});

test('blocking revokes all sessions, hides public data and leaves a reversible audit trail',async()=>{
  const {token}=await exchange(await start('github'),ownerId);
  const key=randomToken();
  await db.prepare("INSERT INTO members(id,token_hash) VALUES('legacy',?)").bind(hash(key)).run();
  const sessions=[await post('key',{},key),await post('key',{},key)];
  const videoId='abc_123-XyZ';
  const id=await post('submit',{...proposal,tabUrl:'https://example.org/tab'},key,201);
  await post('video',{id,videoId,remove:false},key);
  const list=(view,query='')=>post('admin-list',{view,query},token);
  const results=await list('contributions',videoId);
  assert.equal(results.items[0].author,'legacy');
  assert.equal(results.items[0].state,'published');
  assert.deepEqual(results.items[0].videoIds,[videoId]);
  assert.ok(!JSON.stringify(results).includes('anchors'));
  const change=(action,status=200)=>post('admin-change',{...block,action},token,status);
  await change('block');
  await change('block',409);
  assert.equal((await list('members','legacy')).items[0].blocked,1);
  assert.equal((await list('contributions',id)).items[0].state,'blocked');
  await post('admin-change',{...block,id,action:'remove'},token);
  assert.equal((await list('contributions',id)).items[0].state,'removed');
  await post('admin-change',{...block,id,action:'restore'},token);
  assert.equal((await list('contributions',id)).items[0].state,'blocked');
  await post('mine',{},key,401);
  assert.deepEqual(await post('find',pair),[]);
  assert.deepEqual(await post('sources',{recordingId:'youtube.'+videoId}),[]);
  await change('unblock');
  for(const session of sessions)await post('mine',{},session.token,401);
  assert.equal((await post('find',pair))[0].id,id);
  const history=await list('history','legacy');
  assert.deepEqual(history.items.map(e=>e.action),['unblock','block']);
  assert.ok(history.items.every(e=>e.actor&&e.target==='legacy'&&e.createdAt>0&&e.reason===block.reason));
  await assert.rejects(db.prepare('DELETE FROM admin_events').run());
  assert.equal((await list('history')).items.length,4);
});

test('admin removal is atomic and never restores withdrawn or replaced contributions',async()=>{
  const {token}=await exchange(await start('github'),ownerId);
  const user=await exchange(await start('github'));
  const id=await post('submit',{...proposal,tabUrl:'https://example.org/score'},user.token,201);
  const byId=(id,action,status=200)=>post('admin-change',{id,action,reason:'Spam link'},token,status);
  await byId(id,'remove');
  assert.deepEqual(await post('find',pair),[]);
  assert.deepEqual(await post('sources',{recordingId:pair.recordingId}),[]);
  const list=()=>post('admin-list',{view:'contributions'},token);
  assert.equal((await list()).items[0].state,'removed');
  await post('source',{id,tabUrl:'https://example.org/new'},user.token,404);
  await byId(id,'restore');
  assert.equal((await post('find',pair))[0].id,id);
  await byId(id,'remove');
  const next=await post('submit',{...proposal,anchors:[{bar:0,seconds:0},{bar:4,seconds:10}]},user.token,201);
  await byId(id,'restore',409);
  assert.equal((await list()).items.length,1);
  await byId(next,'remove');
  await post('withdraw',{id:next},user.token);
  await byId(next,'restore',409);
  assert.equal((await list()).items.length,0);
  assert.equal((await post('admin-list',{view:'history'},token)).items.length,4);
});

test('only a fresh GitHub admin can review reports and remove a public score, never private backups',async()=>{
  const {token}=await exchange(await start('github'),ownerId);
  const writer=await exchange(await start('google'),'writer');
  const reporter=await exchange(await start('google'),'listener');
  const user=await db.prepare('SELECT member_id FROM sessions WHERE token_hash=?').bind(hash(writer.token)).first('member_id');
  for(const [id,pub] of [['shared',1],['backup',0]]){
    await db.prepare(`INSERT INTO projects(id,owner,object_key,digest,bytes,title,artist,score,recording,track,updated,markers,public,revision)
      VALUES (?,?,?,?,1,'Study','Author',?,'',0,1,0,?,1)`).bind(id,user,id,hash(id),hash('study'),pub).run();
  }
  await post('cloud-report',{id:'shared',reason:'Check the credit'},reporter.token);
  await post('cloud-reports',{},writer.token,403);
  const reports=await post('cloud-reports',{},token);
  assert.equal(reports[0].reason,'Check the credit');
  await post('cloud-moderate',{id:'backup',reason:'Private'},token,404);
  await post('cloud-moderate',{id:'shared',reason:'Wrong attribution'},token);
  assert.equal((await post('cloud-reports',{},token)).length,0);
  assert.equal((await post('cloud-mine',{},writer.token)).items[0].id,'backup');
  assert.equal(await db.prepare('SELECT reason FROM project_removals').first('reason'),'Wrong attribution');
  await db.prepare('UPDATE sessions SET github_until=1 WHERE token_hash=?').bind(hash(token)).run();
  await post('cloud-reports',{},token,403);
});
