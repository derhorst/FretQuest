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

test('the public catalog finds labelled songs and existing tab URLs without disclosing account or timing data',async()=>{
  const listing={title:'Crème brûlée',artist:'Südstraße'};
  const id=await post('submit',{...proposal,listing},author,201);
  const search=(query,page=0)=>post('search',{version:1,query,page});
  const result=await search('sudstrasse CREME');
  assert.equal(result.more,false);
  assert.deepEqual(result.items,[{scoreId:pair.scoreId,recordingId:pair.recordingId,listing,tabUrl:null,id,
    duration:12,standing:'new',up:0,down:0}]);
  assert.deepEqual((await post('mine',{version:1},author)).items[0].listing,listing);
  await post('listing',{version:1,id,listing:null},voter,404);
  await post('listing',{version:1,id,listing:{title:'  '}},author,400);
  await post('listing',{version:1,id,listing:{...listing,path:'private'}},author,400);
  await post('listing',{version:1,id,listing:null},author);
  assert.equal((await search('')).items.length,0);
  await post('source',{version:1,id,tabUrl:'https://example.org/tabs/second-song_42'},author);
  assert.equal((await search('song second')).items[0].id,id);
  await post('video',{version:1,id,videoId:'1234-abcd_2',remove:false},author);
  assert.equal((await search('https://youtu.be/1234-abcd_2')).items[0].id,id);
  await post('source',{version:1,id,tabUrl:null},author);
  assert.equal((await search('1234-abcd_2')).items[0].id,id);
  await post('video',{version:1,id,videoId:'1234-abcd_2',remove:true},author);
  assert.deepEqual((await search('')).items,[]);
  await post('listing',{version:1,id,listing:{title:'New Name'}},author);
  assert.equal((await search('new')).items[0].listing.title,'New Name');
  await post('withdraw',{version:1,id},author);
  assert.deepEqual(await search(''),{items:[],more:false});
  for(const payload of [{query:'%'},{query:'hi',page:-1},{query:'x'.repeat(161)},{query:'a',author:'someone'}])
    await post('search',{version:1,...payload},null,400);
});

test('catalog results are unique by pair, ranked, paginated and limited to visible revisions',async()=>{
  const listing={title:'Quiet evening',artist:'Example'};
  const data={...proposal,listing,recordingId:'youtube.abcdefghijk'};
  const byId=id=>post('find',{...pair,recordingId:data.recordingId,id});
  const first=await post('submit',data,author,201);
  const second=await post('submit',data,voter,201);
  const search=async(query='',page=0)=>(await post('search',{version:1,query,page})).items;
  await post('vote',{version:1,id:first,rating:1},voter);
  assert.deepEqual((await search('abcdefghijk')).map(row=>row.id),[first]);
  assert.deepEqual((await byId(second)).map(row=>row.id),[second]);
  assert.deepEqual(await post('find',{...pair,id:second}),[]);
  await post('find',{...pair,id:''},null,400);
  await db.prepare("UPDATE proposals SET down=5 WHERE id=?").bind(first).run();
  assert.deepEqual((await search()).map(row=>row.id),[second]);
  await db.prepare("UPDATE members SET disabled=1 WHERE id='voter'").run();
  assert.deepEqual(await search(),[]);
  await db.prepare("UPDATE members SET disabled=0 WHERE id='voter'").run();
  const next=await post('submit',{...data,anchors:[{bar:0,seconds:0},{bar:4,seconds:10}]},voter,201);
  assert.deepEqual((await search()).map(row=>row.id),[next]);
  assert.deepEqual(await byId(second),[]);
  for(let i=0;i<15;i++)await post('submit',{...data,recordingId:'youtube.'+String(i).padStart(11,'0')},others[i],201);
  const page=await post('search',{version:1,query:'quiet'});
  assert.ok(page.more);
  assert.equal(page.items.length,15);
  const last=await search('quiet',1);
  assert.equal(last.length,1);
  assert.ok(!page.items.some(item=>item.id===last[0].id));
});

test('musical and grid fingerprints are attached to a single public revision',async()=>{
  const print={track:0,contentId:'c'.repeat(64),gridId:'d'.repeat(64)};
  const data={...proposal,listing:{title:'Study'},print};
  await post('submit',{...data,print:{...print,file:'private'}},author,400);
  const id=await post('submit',data,author,201);
  const result=await post('search',{version:1,query:'study'});
  assert.equal(result.items[0].id,id);
  assert.deepEqual(result.items[0].print,print);
});
test('only the author of an existing timing can enable content matching for its exact score',async()=>{
  const print={track:0,contentId:'c'.repeat(64),gridId:'d'.repeat(64)};
  const id=await post('submit',{...proposal,listing:{title:'Study'}},author,201);
  const payload={version:1,id,print,scoreId:pair.scoreId};
  await post('fingerprint',payload,voter,404);
  await post('fingerprint',{...payload,scoreId:'e'.repeat(64)},author,404);
  await post('fingerprint',payload,author);
  const result=await post('search',{version:1,query:'study'});
  assert.equal(result.items[0].id,id);
  assert.deepEqual(result.items[0].print,print);
  assert.equal((await post('mine',{version:1},author)).items[0].hasPrint,true);
});

test('community storage only exposes the marker catalog and keeps musical fingerprints',async()=>{
  for(const action of ['cloud-search','cloud-mine','cloud-upload','cloud-get']){
    await post(action,{version:1},author,404);
  }
  const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE name IN ('projects','r2_budget','r2_usage','r2_objects','proposal_fingerprints')").all();
  assert.deepEqual(results,[{name:'proposal_fingerprints'}]);
});
