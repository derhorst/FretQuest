import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createTestHarness} from 'wrangler';
import {maxRequest} from '../src/sync/community-wire.ts';

const server=createTestHarness({workers:[{configPath:'./wrangler.jsonc'}]});
const origin='http://localhost:4173';
const pair={version:1,scoreId:'a'.repeat(64),recordingId:'b'.repeat(64)};
const proposal={...pair,duration:12,anchors:[{bar:0,seconds:0},{bar:4,seconds:11,confidence:.85}]};
let db;
const author=randomBytes(32).toString('hex'),voter=randomBytes(32).toString('hex');
before(async()=>{
  await server.listen();
  const worker=server.getWorker();
  await worker.applyD1Migrations('DB');
  db=(await worker.getEnv()).DB;
  for(const [name,token] of [['author',author],['voter',voter]]){
    await db.prepare('INSERT INTO members(id,token_hash) VALUES(?,?)')
      .bind(name,createHash('sha256').update(token).digest('hex')).run();
  }
});
after(()=>server.close());

async function post(action,body,token,status=200){
  const headers={Origin:origin,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const res=await server.fetch('/v1/'+action,{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal(res.status,status,action+' returned '+res.status);
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
  return res.json();
}

test('the Worker rejects foreign origins, private fields, oversize requests and invalid timelines',async()=>{
  const preflight=await server.fetch('/v1/submit',{method:'OPTIONS',headers:{Origin:origin}});
  assert.equal(preflight.status,204);
  const denied=await server.fetch('/v1/find',{method:'POST',headers:{Origin:'https://example.invalid'}});
  assert.equal(denied.status,403);
  assert.equal(denied.headers.get('Access-Control-Allow-Origin'),null);
  await post('find',{...pair,title:'secret'},null,400);
  await post('find',{...pair,scoreId:'short'},null,400);
  await post('find',{...pair,version:2},null,400);
  await post('find','x'.repeat(maxRequest),null,413);
  await post('submit',proposal,null,401);
  await post('submit',proposal,'0'.repeat(64),401);
  await post('submit',{...proposal,author_id:'someone'},author,400);
  await post('submit',{...proposal,duration:1},author,400);
  await post('submit',{...proposal,anchors:proposal.anchors.slice().reverse()},author,400);
  await post('submit',{...proposal,anchors:[...proposal.anchors,{bar:5,seconds:12,label:'secret'}]},author,400);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM proposals').first('n'),0);
});

test('only reviewed exact matches are visible, with reversible votes and author-only withdrawal',async()=>{
  const id=await post('submit',proposal,author,201);
  assert.deepEqual(await post('find',pair),[]);
  const item={version:1,id};
  await post('vote',{...item,rating:1},voter,404);
  await db.prepare("UPDATE proposals SET status='published' WHERE id=?").bind(id).run();
  assert.deepEqual(await post('find',{...pair,recordingId:'youtube.abcdefghijk'}),[]);
  assert.deepEqual(await post('find',{...pair,scoreId:'c'.repeat(64)}),[]);
  await post('vote',{...item,rating:1},author,404);
  await post('vote',{...item,rating:0},voter,400);
  await post('vote',{...item,rating:1},voter);
  await post('vote',{...item,rating:-1},voter);
  assert.deepEqual(await post('find',pair),[{...proposal,id,up:0,down:1}]);
  await post('report',{...item,reason:'timing'},voter);
  assert.equal(await db.prepare('SELECT reason FROM reports').first('reason'),'timing');
  const revision=await post('submit',proposal,author,201);
  assert.equal(await db.prepare('SELECT previous_id FROM proposals WHERE id=?').bind(revision).first('previous_id'),id);
  await post('withdraw',item,voter,404);
  await post('withdraw',item,author);
  assert.deepEqual(await post('find',pair),[]);
  await db.prepare("UPDATE members SET disabled=1 WHERE id='author'").run();
  await post('submit',proposal,author,401);
});

test('the response contains at most ten published rows',async()=>{
  const source={...pair,recordingId:'youtube.abcdefghijk'};
  await db.prepare('INSERT OR IGNORE INTO arrangements(score_id) VALUES (?)').bind(source.scoreId).run();
  await db.prepare('INSERT INTO recordings(id) VALUES (?)').bind(source.recordingId).run();
  await db.batch(Array.from({length:12},(_,i)=>db.prepare(`INSERT INTO proposals
    (id,score_id,recording_id,author_id,version,duration,anchors,status) VALUES (?,?,?,'author',1,12,?,'published')`)
    .bind('p'+i,source.scoreId,source.recordingId,JSON.stringify(proposal.anchors))));
  assert.equal((await post('find',source)).length,10);
});

test('the production configuration accepts Pages and rejects development origins',async()=>{
  const production=createTestHarness({workers:[{configPath:'./wrangler.jsonc',env:'production'}]});
  try{
    await production.listen();
    await production.getWorker().applyD1Migrations('DB');
    const query=Origin=>production.fetch('/v1/find',{
      method:'POST',headers:{Origin,'Content-Type':'application/json'},body:JSON.stringify(pair)
    });
    const pages='https://derhorst.github.io';
    const response=await query(pages);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),pages);
    assert.deepEqual(await response.json(),[]);
    for(const blocked of [origin,'http://127.0.0.1:4173',pages+'.example.invalid']){
      assert.equal((await query(blocked)).status,403);
    }
  }finally{await production.close();}
});
