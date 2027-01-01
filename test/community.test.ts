import {test} from 'node:test';
import assert from 'node:assert/strict';
import {communityOrigin,connectCommunity,CommunityError} from '../src/sync/community-client.ts';
import {maxResponse,readJson} from '../src/sync/community-wire.ts';
import {bestMatches,type Candidate} from '../src/sync/matching.ts';

const origin='https://community.example';
const token='9'.repeat(64);
const pair={version:1 as const,scoreId:'a'.repeat(64),recordingId:'youtube.abcdefghijk'};
const markers={...pair,duration:5,anchors:[{bar:0,seconds:0},{bar:2,seconds:5}]};
const profile:Candidate={...markers,id:'private',title:'private',sound:new Int8Array(20),structure:new Uint16Array(4)};

test('a static build has no public destination and uses only the loopback Worker on localhost',()=>{
  assert.equal(communityOrigin('derhorst.github.io'),'');
  assert.equal(communityOrigin('example.org'),'');
  assert.equal(communityOrigin('127.0.0.1'),'http://127.0.0.1:8787');
});

test('the client sends only IDs for lookup, authenticates writes and never auto-applies results',async()=>{
  const requests:string[]=[];
  const provider=connectCommunity(origin,token,new AbortController().signal,async(url,init)=>{
    assert.equal(init?.method,'POST');
    assert.equal(init.credentials,'omit');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.redirect,'error');
    const auth=new Headers(init.headers).get('Authorization');
    const body=JSON.parse(String(init.body));
    const action=String(url).split('/').at(-1)!;
    requests.push(action);
    if(action==='find'){
      assert.equal(auth,null);
      assert.deepEqual(body,pair);
      return Response.json([{...markers,id:'known',up:42,down:0}]);
    }
    assert.equal(auth,'Bearer '+token);
    if(action==='submit')assert.deepEqual(body,markers);
    assert.doesNotMatch(JSON.stringify(body),/private|title|structure|sound/);
    return Response.json(action==='submit'?'known':true);
  });
  const result=await bestMatches(profile,[0,2.5,5].map(time=>({time,label:''})),[provider]);
  assert.equal(result.length,1);
  assert.equal(result[0].automatic,false);
  const id=await provider.submit(profile);
  await provider.vote(id,1);
  await provider.report(id,'timing');
  await provider.withdraw(id);
  assert.deepEqual(requests,['find','submit','vote','report','withdraw']);
});

test('out-of-range markers cannot hide other compatible results',async()=>{
  const row={...markers,id:'ok',up:1,down:0};
  const provider=connectCommunity(origin,'',new AbortController().signal,async()=>Response.json([
    {...row,id:'long-score',anchors:[{bar:0,seconds:0},{bar:3,seconds:5}]},
    {...row,id:'long-recording',duration:6,anchors:[{bar:0,seconds:0},{bar:2,seconds:6}]},
    row
  ]));
  assert.deepEqual((await provider.find(profile)).map(item=>item.id),['ok']);
});

test('revoking consent cancels pending requests and prevents further access',async()=>{
  const controller=new AbortController();
  let requests=0;
  const provider=connectCommunity(origin,token,controller.signal,async(_,init)=>{
    requests++;
    return new Promise((_,reject)=>init!.signal!.addEventListener('abort',()=>reject(Error('aborted'))));
  });
  const request=provider.find(profile);
  controller.abort();
  await assert.rejects(request,/aborted/);
  assert.deepEqual(await provider.find(profile),[]);
  await assert.rejects(provider.submit(profile));
  assert.equal(requests,1);
});

test('oversize responses, missing credentials and a failed service cannot replace local markers',async()=>{
  await assert.rejects(readJson(new Response('x'.repeat(maxResponse+1)),maxResponse),RangeError);
  const provider=connectCommunity(origin,'',new AbortController().signal,async()=>new Response(null,{status:503}));
  await assert.rejects(provider.submit(profile),e=>e instanceof CommunityError&&e.status===401);
  const matches=await bestMatches(profile,[0,2.5,5].map(time=>({time,label:''})),[provider,{find:async()=>[profile]}]);
  assert.deepEqual(matches.map(m=>m.candidate.id),['private']);
});
