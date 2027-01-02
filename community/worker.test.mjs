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

import {uploadBody} from '../src/sync/cloud-wire.ts';

const permission={license:'CC-BY-4.0',credit:'Test author',label:'Guitar',url:'',confirmed:true};
const hash=data=>createHash('sha256').update(data).digest('hex');
function bundle(title='Test',audio=''){
  const score='Test score data',scoreId=hash(score);
  const manifest={format:'fretted',version:1,title,artist:'Artist',workId:scoreId,score:{ext:'.txt',size:score.length},
    source:{scoreId,track:0,recordingId:audio?hash(audio):''},settings:{},
    audio:audio?{ext:'.ogg',size:audio.length}:undefined};
  const json=JSON.stringify(manifest),length=Buffer.alloc(4);
  length.writeUInt32BE(Buffer.byteLength(json));
  return new Blob(['FRETTED\n',length,json,score,audio]);
}
async function cloud(action,data={},token,status=200){
  const headers={Origin:origin};
  if(token)headers.Authorization='Bearer '+token;
  if(!(data instanceof Blob))headers['Content-Type']='application/json';
  const body=data instanceof Blob?data:JSON.stringify({version:1,...data});
  const res=await server.fetch('/v1/cloud-'+action,{method:'POST',headers,body});
  assert.equal(res.status,status,action+' returned '+res.status);
  return action==='get'&&res.ok?res.blob():res.json();
}
test('private R2 projects are isolated, compare-and-swap protected and deleted with their bytes',async()=>{
  const backup=uploadBody(bundle('A','test audio'),{access:'private'});
  await cloud('upload',backup,undefined,401);
  const entry=await cloud('upload',backup,author,201);
  assert.equal((await cloud('search')).items.length,0);
  assert.equal((await cloud('mine',{},voter)).items.length,0);
  await cloud('get',entry,undefined,404);
  await cloud('get',entry,voter,404);
  await cloud('remove',entry,voter,404);
  assert.equal(await (await cloud('get',entry,author)).text(),await bundle('A','test audio').text());
  const update=uploadBody(bundle('B','test audio'),{access:'private',previous:entry.digest});
  const newer=await cloud('upload',update,author,201);
  await cloud('upload',update,author,409);
  assert.equal(newer.id,entry.id);
  await cloud('get',entry,author,409);
  assert.equal((await cloud('mine',{},author)).items[0].revision,2);
  const bucket=(await server.getWorker().getEnv()).SCORES;
  assert.equal((await bucket.list()).objects.length,1);
  await cloud('remove',newer,author);
  assert.equal((await bucket.list()).objects.length,0);
});
test('published projects require rights, exclude local audio, expose versions, votes and reports',async()=>{
  const publish=(params={},file=bundle())=>uploadBody(file,{access:'public',permission:{...permission,...params}});
  await cloud('upload',publish({},bundle('Title','test audio')),author,400);
  const content=Buffer.from(await publish().arrayBuffer());
  content[content.length-1]^=1;
  await cloud('upload',new Blob([content],{type:'application/octet-stream'}),author,400);
  const invalid=Buffer.from(await publish().arrayBuffer());
  invalid.write('null',invalid.indexOf('true'));
  await cloud('upload',new Blob([invalid],{type:'application/octet-stream'}),author,400);
  const first=await cloud('upload',publish(),author,201);
  const original=await cloud('get',first);
  assert.equal(await original.text(),await bundle().text());
  await cloud('upload',publish({revisionOf:first.id}),voter,403);
  const next=await cloud('upload',publish({revisionOf:first.id}),author,201);
  const other=await cloud('upload',publish({alternativeTo:first.id,label:'Acoustic'}),voter,201);
  await cloud('vote',{id:next.id,rating:1},author,403);
  await cloud('vote',{id:next.id,rating:1},voter);
  const page=await cloud('search',{query:'test artist'});
  assert.equal(page.items.length,2);
  assert.equal(page.items[0].id,next.id);
  assert.equal(page.items[0].up,1);
  assert.equal(page.items[0].revision,2);
  assert.equal(page.items[1].id,other.id);
  assert.equal(page.items[1].license,permission.license);
  assert.equal((await cloud('search',{family:first.id})).items.length,3);
  await cloud('report',{id:next.id,reason:'Wrong attribution'},voter);
  await cloud('reports',{},author,403);
  await cloud('moderate',{id:next.id,reason:'Removed'},voter,403);
  await cloud('remove',next,author);
  await cloud('get',next,undefined,404);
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

test('storage is reserved globally before PUT, including replacement overlap, and freed only after deletion',async()=>{
  const a=uploadBody(bundle('A'),{access:'private'});
  const size=bundle('A').size;
  await db.prepare('UPDATE r2_budget SET max_bytes=?').bind(size).run();
  const first=await cloud('upload',a,author,201);
  assert.deepEqual(await cloud('upload',a,voter,507),{limit:'storage'});
  const update=uploadBody(bundle('B'),{access:'private',previous:first.digest});
  await cloud('upload',update,author,507);
  assert.equal((await cloud('get',first,author)).size,size);
  const usage=()=>db.prepare('SELECT reserved, puts, gets FROM r2_usage').first();
  assert.deepEqual(await usage(),{reserved:size,puts:1,gets:1});
  await db.prepare('UPDATE r2_budget SET max_bytes=?').bind(2*size).run();
  const next=await cloud('upload',update,author,201);
  await cloud('upload',update,author,409);
  assert.deepEqual(await usage(),{reserved:size,puts:3,gets:1});
  await db.prepare('UPDATE r2_budget SET max_puts=0,max_gets=0').run();
  await cloud('remove',next,author);
  assert.deepEqual(await usage(),{reserved:0,puts:3,gets:1});
  const bucket=(await server.getWorker().getEnv()).SCORES;
  assert.equal((await bucket.list()).objects.length,0);
});

test('one slot admits only one concurrent writer and one reader across accounts, then rolls over in UTC',async()=>{
  await db.prepare('UPDATE r2_budget SET max_puts=1,max_gets=1').run();
  const body=uploadBody(bundle(),{access:'public',permission});
  const statuses=await Promise.all([author,voter].map(token=>server.fetch('/v1/cloud-upload',{
    method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body
  }).then(r=>r.status)));
  assert.deepEqual(statuses.sort(),[201,429]);
  assert.deepEqual(await cloud('upload',body,voter,429),{limit:'uploads'});
  const [p]=(await cloud('search')).items;
  const get={id:p.id,digest:p.digest};
  await cloud('get',{...get,digest:'wrong'},author,409);
  assert.equal((await cloud('get',get)).size,bundle().size);
  assert.deepEqual(await cloud('get',get,voter,429),{limit:'downloads'});
  assert.equal((await cloud('search')).items.length,1);
  assert.equal((await post('search',{version:1,query:''})).items.length,0);
  await db.prepare('UPDATE r2_budget SET get_day=get_day-1,put_day=put_day-1').run();
  assert.equal((await cloud('get',get,voter)).size,bundle().size);
  await cloud('upload',body,author,201);
  const usage=await db.prepare('SELECT puts,gets,reserved FROM r2_usage').first();
  assert.deepEqual(usage,{puts:1,gets:1,reserved:2*bundle().size});
});

test('a failed or missing budget cannot authorize a new object',async()=>{
  await db.prepare('DELETE FROM r2_budget').run();
  await cloud('upload',uploadBody(bundle(),{access:'private'}),author,503);
  assert.equal((await (await server.getWorker().getEnv()).SCORES.list()).objects.length,0);
});
