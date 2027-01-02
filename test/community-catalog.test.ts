import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogPage,catalogQuery,publicName,recordingTabs,scoreMatch,sourceLabel,terms,type CatalogSong} from '../src/sync/community-catalog.ts';
import {connectCommunity,transport} from '../src/sync/community-client.ts';
import {exactSource,fetchMarkers,libraryScore,videosFor} from '../src/studio/community-import.ts';
import {identity,syncKey,timingRecords} from '../src/studio/transfer.ts';
import {findSong,songKey,sourceLink} from '../src/library/song-sources.ts';
import {synced} from '../src/library/song-stats.ts';
import type {Song} from '../src/library/song-store.ts';

const original='abc_DEF-123',live='ghijklMNOP1',scoreId='1'.repeat(64),audioId='2'.repeat(64);
const pair={version:1 as const,scoreId,recordingId:'youtube.'+original};
const listing={title:'Blaue Hügel',artist:'Studio Test'};
const anchors=[{bar:0,seconds:0},{bar:2,seconds:6}];
const item:CatalogSong={...pair,listing,id:'revision2',duration:12,standing:'new',up:0,down:0,videoIds:[live]};
const score:Song={key:songKey(scoreId,{kind:'youtube',id:original}),scoreId,name:'file.gp',title:'Private name',
  track:0,trackName:'Guitar',updated:1,backing:{kind:'youtube',id:live},alternates:[{kind:'youtube',id:original}]};

test('catalog terms ignore case, punctuation, accents, repeats and private URL parameters',()=>{
  assert.deepEqual(terms('  HÜGEL,straße hugel ÉTÉ'),['hugel','strasse','ete']);
  assert.equal(catalogQuery('https://www.youtube.com/watch?v='+original+'&list=private'),original);
  assert.equal(catalogQuery('https://user:pass@example.org/tabs/test-song?token=private#more'),'example.org/tabs/test-song');
  assert.equal(sourceLabel({...item,tabUrl:'https://example.org/tabs/test-song'}),'test song');
  assert.deepEqual(publicName({title:'  Test  '}),{title:'Test',artist:''});
  for(const name of [{title:' '},{title:'a\nb'},{title:'a',file:'private'},{title:'a',artist:7}])
    assert.equal(publicName(name),undefined);
});

test('public search omits credentials, and only explicit song names are submitted',async()=>{
  const origin='https://community.example',token='9'.repeat(64),signal=new AbortController().signal;
  const bodies:object[]=[];
  const send:typeof fetch=async(url,init)=>{
    const auth=new Headers(init?.headers).get('Authorization');
    if(String(url).endsWith('/search')){
      assert.equal(auth,null);
      assert.equal(init?.credentials,'omit');
      return Response.json({items:[item],more:false});
    }
    assert.equal(auth,'Bearer '+token);
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json('accepted');
  };
  const page=await transport(origin,token,signal,send)('search',{version:1,query:'studio'});
  assert.deepEqual(catalogPage(page).items[0].listing,listing);
  const community=connectCommunity(origin,token,signal,send);
  const proposal={...pair,duration:12,anchors};
  const local={...proposal,title:'Private',structure:new Uint16Array(8),sound:new Int8Array(8)};
  await community.submit(local);
  await community.submit(local,undefined,listing);
  await assert.rejects(community.submit(local,undefined,{title:'',artist:'x'}));
  assert.deepEqual(bodies,[proposal,{...proposal,listing}]);
});

test('only visible and safely linked results reach the catalog',()=>{
  const parse=(patch:Partial<CatalogSong>)=>catalogPage({items:[{...item,...patch}],more:false}).items[0];
  assert.throws(()=>parse({standing:'low'}));
  assert.throws(()=>parse({scoreId:'wrong'}));
  assert.throws(()=>parse({listing:undefined,videoIds:[],recordingId:audioId,tabUrl:'javascript:void(0)'}));
  assert.equal(parse({tabUrl:'javascript:void(0)'}).tabUrl,undefined);
  assert.deepEqual(parse({videoIds:[live,'../bad',live]}).videoIds,[live]);
  assert.deepEqual(videosFor(item),[original,live]);
});

test('a catalog link selects the matching alternate even when its ID is the stable library key',()=>{
  const saved=libraryScore([score],item)!;
  assert.equal(saved.backing?.id,original);
  const params=new URL(sourceLink(saved),'https://example.org').searchParams;
  assert.equal(findSong([score],params.get('song')!,params.get('source'))?.backing?.id,original);
  assert.equal(findSong([score],score.key)?.backing?.id,live);
  assert.equal(findSong([score],score.key,'unrelated'),undefined);
  const local={...item,recordingId:audioId};
  assert.equal(libraryScore([score],local)?.backing,undefined);
  assert.equal(libraryScore([score],{...item,scoreId:'3'.repeat(64)}),undefined);
  assert.equal(exactSource(local,scoreId,audioId,''),true);
  assert.equal(exactSource(item,scoreId,undefined,'https://youtu.be/'+original),true);
  assert.equal(exactSource(item,scoreId,undefined,'https://youtu.be/'+live),false);
  assert.equal(exactSource(item,'3'.repeat(64),undefined,'https://youtu.be/'+original),false);
});

test('marker import rechecks the selected revision, timing, visibility and exact pair',async()=>{
  const match={...item,...pair,anchors};
  const timing=await fetchMarkers(async(action,body)=>{
    assert.equal(action,'find');
    assert.deepEqual(body,{...pair,id:item.id});
    return [match];
  },item);
  assert.deepEqual(JSON.parse(JSON.stringify(timing)),{anchors});
  for(const results of [[],[{...match,id:'replacement'}],[{...match,standing:'low'}],
    [{...match,recordingId:audioId}],[{...match,duration:11}],
    [{...match,anchors:[anchors[0],{bar:2,seconds:.001}]}]])
    await assert.rejects(fetchMarkers(async()=>results,item));
  const saved=libraryScore([score],item)!;
  const key=syncKey(identity(saved));
  let local='[]';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>k===key?local:null}});
  try{
    assert.equal(synced(saved),false);
    assert.ok(timingRecords(saved,timing).has(key));
    local=JSON.stringify([{bar:1,seconds:4}]);
    assert.ok(synced(saved));
    assert.equal(timingRecords(saved,timing).size,0);
    assert.equal(synced(score),false);
  }finally{Reflect.deleteProperty(globalThis,'localStorage');}
});

test('recording search imports the selected timing for a differently formatted musical match',async()=>{
  const print={track:0,gridId:'3'.repeat(64),contentId:'4'.repeat(64)};
  const row={...item,tabUrl:'https://example.org/tabs/one',print};
  const [tab]=recordingTabs([row],pair.recordingId);
  assert.deepEqual(tab.timing,catalogPage({items:[row],more:false}).items[0]);
  assert.equal(scoreMatch(tab.timing!,'5'.repeat(64),print),'musical');
  assert.equal(scoreMatch(tab.timing!,'5'.repeat(64),{...print,gridId:audioId}),'different');
  const result=await fetchMarkers(async(action,data)=>{
    assert.equal(action,'find');
    assert.deepEqual(data,{...pair,id:row.id});
    return [{...row,version:1,anchors}];
  },tab.timing!);
  assert.deepEqual(result.anchors.map(a=>a.seconds),[0,6]);
});

test('recording search separates link-only, direct and linked-video matches',()=>{
  const row={...item,recordingId:audioId,tabUrl:'https://example.org/tabs/one'};
  const video='youtube.'+live;
  assert.equal(recordingTabs([row],audioId)[0].timing?.id,item.id);
  assert.equal(recordingTabs([{...row,related:true}],video)[0].timing?.recordingId,audioId);
  for(const candidate of [row,{...row,related:true,videoIds:[]},{...row,related:true,recordingId:pair.recordingId},
    {...row,recordingId:video,id:undefined},{...row,recordingId:video,duration:-1}]){
    const [tab]=recordingTabs([candidate],video);
    assert.equal(tab.tabUrl,row.tabUrl);
    assert.equal(tab.timing,undefined);
  }
  assert.deepEqual(recordingTabs(Array(11).fill(row),audioId),[]);
});
