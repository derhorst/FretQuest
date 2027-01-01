import {test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createTestHarness} from 'wrangler';
import {maxRequest} from '../src/sync/community-wire.ts';

let server;
const origin='http://localhost:4173';
const pair={version:1,scoreId:'a'.repeat(64),recordingId:'b'.repeat(64)};
const proposal={...pair,duration:12,anchors:[{bar:0,seconds:0},{bar:4,seconds:11,confidence:.85}]};
let db;
const author=randomBytes(32).toString('hex'),voter=randomBytes(32).toString('hex');
const others=Array.from({length:15},()=>randomBytes(32).toString('hex'));
beforeEach(async()=>{
  server=createTestHarness({workers:[{configPath:'./wrangler.jsonc'}]});
  await server.listen();
  const worker=server.getWorker();
  await worker.applyD1Migrations('DB');
  db=(await worker.getEnv()).DB;
  for(const [name,token] of [['author',author],['voter',voter],...others.map((token,i)=>['user'+i,token])]){
    await db.prepare('INSERT INTO members(id,token_hash) VALUES(?,?)')
      .bind(name,createHash('sha256').update(token).digest('hex')).run();
  }
});
afterEach(()=>server.close());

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

test('valid submissions appear immediately, votes can change, only authors can withdraw',async()=>{
  const id=await post('submit',proposal,author,201);
  assert.deepEqual(await post('find',pair),[{...proposal,id,up:0,down:0,standing:'new'}]);
  const item={version:1,id};
  await post('submit',proposal,author,409);
  assert.deepEqual(await post('find',{...pair,recordingId:'youtube.abcdefghijk'}),[]);
  assert.deepEqual(await post('find',{...pair,scoreId:'c'.repeat(64)}),[]);
  await post('vote',{...item,rating:1},author,404);
  await post('vote',{...item,rating:0},voter,400);
  await post('vote',{...item,rating:1},voter);
  await post('vote',{...item,rating:-1},voter);
  assert.deepEqual(await post('find',pair),[{...proposal,id,up:0,down:1,standing:'rated'}]);
  const revision=await post('submit',{...proposal,anchors:[{bar:0,seconds:0},{bar:4,seconds:10}]},author,201);
  assert.deepEqual((await post('find',pair)).map(row=>row.id),[revision]);
  assert.equal((await post('mine',{version:1},author)).items.find(row=>row.id===id).status,'superseded');
  assert.equal(await db.prepare('SELECT previous_id FROM proposals WHERE id=?').bind(revision).first('previous_id'),id);
  await post('withdraw',item,voter,404);
  await post('withdraw',{version:1,id:revision},author);
  assert.deepEqual(await post('find',pair),[]);
  await db.prepare("UPDATE members SET disabled=1 WHERE id='author'").run();
  await post('submit',proposal,author,401);
});

test('implausible timings are rejected automatically without creating a queue',async()=>{
  for(const [bar,seconds,duration] of [[4,.3,14],[1,65,68]]){
    await post('submit',{...proposal,duration,anchors:[{bar:0,seconds:0},{bar,seconds}]},others[0],422);
  }
  await post('submit',{...proposal,anchors:[{bar:0,seconds:0,scoreOrigin:99},{bar:1,seconds:3}]},others[0],422);
  assert.deepEqual((await post('mine',{version:1},others[0])).items,[]);
  for(const action of ['report','queue','resolve'])await post(action,{version:1},others[0],404);
});

test('the strongest vote survives more than ten newer proposals',async()=>{
  const source={...pair,recordingId:'youtube.abcdefghijk'};
  const id=await post('submit',{...proposal,...source},others[0],201);
  for(const token of others.slice(1,4))await post('vote',{version:1,id,rating:1},token);
  await db.batch(Array.from({length:12},(_,i)=>db.prepare(`INSERT INTO proposals
    (id,score_id,recording_id,author_id,version,duration,anchors,status,quality,created_at)
    VALUES (?,?,?,?,1,12,?,'published',1,unixepoch()+1)`)
    .bind('p'+i,source.scoreId,source.recordingId,'user'+(i+1),JSON.stringify(proposal.anchors))));
  const rows=await post('find',source);
  assert.equal(rows.length,10);
  assert.equal(rows[0].id,id);
  assert.equal(rows[0].standing,'trusted');
  assert.equal(rows[0].up,3);
  assert.ok(rows.every(row=>!('author_id' in row)));
});

test('one vote per account, no manual decisions, weak ratings disappear at the threshold',async()=>{
  const source={...pair,scoreId:'d'.repeat(64)};
  const id=await post('submit',{...proposal,...source},others[0],201);
  const vote=(number,rating)=>post('vote',{version:1,id,rating},others[number]);
  await vote(1,-1);
  await vote(1,-1);
  await vote(2,-1);
  const early=await post('find',source);
  assert.equal(early[0].down,2);
  await vote(3,1);
  await vote(4,1);
  await vote(5,-1);
  const divided=await post('find',source);
  assert.equal(divided[0].up,2);
  assert.equal(divided[0].down,3);
  await vote(6,-1);
  assert.deepEqual(await post('find',source),[]);
  const mine=await post('mine',{version:1},others[0]);
  const hidden=mine.items.find(row=>row.id===id);
  assert.equal(hidden.status,'hidden');
  assert.equal(hidden.standing,'low');
  await post('submit',{...proposal,...source},others[0],409);
  const replacement=await post('submit',{...proposal,...source,anchors:[{bar:0,seconds:1},{bar:4,seconds:11}]},others[0],201);
  assert.equal((await post('find',source))[0].id,replacement);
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
