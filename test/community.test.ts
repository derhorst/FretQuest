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
  await provider.withdraw(id);
  assert.deepEqual(requests,['find','submit','vote','withdraw']);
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

test('login destinations must match provider, callback, state and proof key',async()=>{
  const {checkLoginUrl}=await import('../src/sync/community-session.ts');
  const {authorize,challenge,randomToken}=await import('../src/sync/community-account.ts');
  const state=randomToken(),pkce=await challenge(randomToken());
  assert.equal(pkce.length,43);
  const redirect='https://derhorst.github.io/Fretted/oauth-github.html';
  const params=new URLSearchParams({state,code_challenge:pkce,code_challenge_method:'S256',redirect_uri:redirect});
  const check=(url:string)=>checkLoginUrl('github',state,url,pkce,redirect);
  const url=authorize.github+'?'+params;
  assert.equal(check(url),url);
  for(const invalid of [
    url.replace('github.com','github.com.example.invalid'),url.replace(authorize.github,authorize.google),
    url.replace(state,randomToken()),url.replace(pkce,'wrong'),url.replace('S256','plain'),
    url.replace('oauth-github','oauth-google')
  ])assert.throws(()=>check(invalid));
});

test('account transport keeps credentials off public requests and validates private responses',async()=>{
  const {validSession}=await import('../src/sync/community-session.ts');
  const {transport}=await import('../src/sync/community-client.ts');
  const {contributions}=await import('../src/sync/community-account.ts');
  const valid={provider:'github' as const,token,expiresAt:Math.floor(Date.now()/1000)+3600};
  assert.ok(validSession(valid));
  assert.equal(validSession({...valid,expiresAt:1}),false);
  assert.equal(validSession({...valid,token:'invalid'}),false);
  const send=transport(origin,token,new AbortController().signal,async(url,init)=>{
    const auth=new Headers(init?.headers).get('Authorization');
    assert.equal(auth,String(url).endsWith('/mine')?'Bearer '+token:null);
    return Response.json([]);
  });
  for(const method of ['providers','login','exchange','mine'] as const)await send(method,{version:1});
  const row={...pair,id:'a',createdAt:100,markers:2,duration:12,up:0,down:0,status:'published' as const,standing:'new' as const};
  const page={items:[row],more:false};
  assert.deepEqual(contributions(page),page);
  assert.throws(()=>contributions({...page,items:[row,row]}));
  assert.throws(()=>contributions({...page,items:[{...row,markers:-1}]}));
  assert.throws(()=>contributions({...page,more:true}));
});

test('community ranking prioritizes votes, excludes implausible and hidden versions and keeps local choice',async()=>{
  const rows=[
    {...markers,id:'new',up:0,down:0,standing:'new'},
    {...markers,id:'hidden',up:0,down:3,standing:'low'},
    {...markers,id:'fast',up:90,down:0,standing:'trusted',anchors:[{bar:0,seconds:0},{bar:2,seconds:.02}]},
    {...markers,id:'favorite',up:4,down:0,standing:'trusted'}
  ];
  const provider=connectCommunity(origin,'',new AbortController().signal,async()=>Response.json(rows));
  const results=await bestMatches(profile,[0,2.5,5].map(time=>({time,label:''})),[provider]);
  assert.deepEqual(results.map(row=>row.candidate.id),['favorite','new']);
  assert.ok(results.every(row=>!row.automatic));
});

test('automatic timing checks allow sparse markers, pickups and large tempo changes',async()=>{
  const {trust,timingIssue,timingQuality}=await import('../src/sync/community-rating.ts');
  assert.equal(trust({up:0,down:0}),.5);
  assert.ok(trust({up:5,down:0})>trust({up:1,down:0}));
  const sparse=[{bar:0,seconds:1},{bar:1,seconds:1.2},{bar:30,seconds:87}];
  assert.equal(timingIssue(sparse,90),undefined);
  assert.equal(timingIssue([{bar:0,seconds:0},{bar:2,seconds:121}],122),'pace');
  assert.equal(timingIssue([{bar:0,seconds:0,scoreOrigin:9},{bar:2,seconds:5}],5),'outside');
  assert.equal(timingQuality(sparse,90),timingQuality(sparse.map(a=>({...a,confidence:1})),90));
});

test('source links are opt-in, public HTTPS only, and recording lookup is anonymous',async()=>{
  const {tabSource}=await import('../src/sync/tab-source.ts');
  const {recordingTabs}=await import('../src/sync/community-catalog.ts');
  const {transport}=await import('../src/sync/community-client.ts');
  const publicUrl='https://tabs.example.org/score?id=123';
  assert.equal(tabSource(publicUrl),publicUrl);
  for(const input of ['javascript:alert(1)','data:text/html,bad','http://tabs.example.org',
    'https://localhost/a','https://127.0.0.1','https://[::1]/','https://user:pass@tabs.example.org/',
    'https://tabs.example.org/?access_token=secret','https://tabs.example.org/'+ 'x'.repeat(1024)]){
    assert.equal(tabSource(input),undefined);
  }
  const sent:object[]=[];
  const provider=connectCommunity(origin,token,new AbortController().signal,async(_,init)=>{
    sent.push(JSON.parse(String(init?.body)));
    return Response.json('public');
  });
  await provider.submit({...profile,tabUrl:publicUrl});
  await provider.submit(profile,publicUrl);
  await assert.rejects(provider.submit(profile,'javascript:alert(1)'));
  assert.deepEqual(sent,[markers,{...markers,tabUrl:publicUrl}]);
  const query={version:1,recordingId:pair.recordingId};
  const source={scoreId:pair.scoreId,tabUrl:publicUrl,standing:'new',up:0,down:0};
  const lookup=transport(origin,token,new AbortController().signal,async(_,init)=>{
    assert.equal(new Headers(init?.headers).get('Authorization'),null);
    assert.deepEqual(JSON.parse(String(init?.body)),query);
    return Response.json([source,{...source,tabUrl:'javascript:alert(1)'},{...source,standing:'low'}]);
  });
  assert.deepEqual(recordingTabs(await lookup('sources',query),query.recordingId),[source]);
});
