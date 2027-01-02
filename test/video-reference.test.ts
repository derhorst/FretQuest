import {test} from 'node:test';
import assert from 'node:assert/strict';
import {linkedVideo,fetchMarkers} from '../src/studio/community-import.ts';
import {timingRecords} from '../src/studio/transfer.ts';
import {sameVideoDuration,videoOverviewMap,videoReference,videoTiming} from '../src/sync/video-reference.ts';
import {makePracticeVersion,repeatChoice} from '../src/sync/repeat.ts';
import {TimeMap} from '../src/sync/sync.ts';
import {connectCommunity} from '../src/sync/community-client.ts';
import {rankMatches} from '../src/sync/matching.ts';
import {songKey,type Song} from '../src/library/song-store.ts';

const scoreId='a'.repeat(64),audio='b'.repeat(64),video='abc_123-DEF',link='https://youtu.be/'+video;
const prefix='guitar-detect.sync.v1.'+scoreId+'.',id='youtube.'+video;
const bars=[0,3,6,9,12].map(time=>({time,label:String(time)}));
test('a linked recording keeps its confirmed opening passes and unrelated gaps',()=>{
  const map=new TimeMap(bars,18);
  const reference=videoTiming(map,{duration:18,anchors:[
    {bar:0,seconds:0,confidence:.6,extraBars:2,repeatBar:true},
    {bar:1,seconds:6,confidence:.8},{bar:2,seconds:8,confidence:.5,extraBars:1},
    {bar:3,seconds:12,confidence:.8},{bar:4,seconds:14,confidence:.8}
  ]},'take');
  map.restore(reference?.anchors);
  assert.deepEqual(map.repeatedBars().get(0),{start:0,span:2,count:3});
  assert.deepEqual(map.recordingGaps(),[{from:10,to:12}]);
});
const anchors=[{bar:0,seconds:.35},{bar:1,seconds:3.4,confidence:.83},
  {bar:2,seconds:7.8,uncertain:true,confidence:.47},{bar:3,seconds:9.3},{bar:4,seconds:12.4}];
const entry={version:1,id:'take1',scoreId,recordingId:audio,videoIds:[video],duration:14.16,
  anchors,up:1,down:0,standing:'rated' as const};
const song:Song={key:songKey(scoreId),scoreId,title:'Test',name:'test.gp',track:0,trackName:'Guitar',
  updated:1,backing:{kind:'youtube',id:video}};
const storage=(data:Map<string,string>)=>({getItem:(key:string)=>data.get(key)??null});

test('a saved video overview uses local timing without consuming pending community markers',()=>{
  const key=prefix+id;
  const data=new Map([[key+'.reference',JSON.stringify(entry)]]);
  const preview=()=>videoOverviewMap(storage(data),key,bars,()=>assert.fail('no repeats requested'));
  assert.equal(preview()?.duration,12);
  assert.equal(preview()?.hasSync,false);
  data.set(key,JSON.stringify(anchors));
  assert.equal(preview()?.duration,12.4);
  data.set(key,JSON.stringify({version:2,anchors}));
  data.set(key+'.duration','15');
  assert.equal(preview()?.duration,15);
  assert.equal(preview()?.media(6),7.8);
  assert.equal(data.get(key+'.reference'),JSON.stringify(entry));
  data.set(key,'invalid');
  assert.equal(preview(),undefined);
});

test('the offline video overview follows the saved repeat version',()=>{
  const key=prefix+id;
  const original=new TimeMap(bars,15);
  original.restore(anchors);
  const plan=makePracticeVersion(original,[{first:0,end:3,missing:1}]);
  const data=new Map([[key+'.duration','15'],[key,JSON.stringify(anchors)],[key+'.repeat',repeatChoice(plan)]]);
  const preview=videoOverviewMap(storage(data),key,bars,()=>[]);
  assert.equal(preview?.duration,plan.map.duration);
  assert.equal(preview?.media(9),plan.map.media(9));
});

test('a cued video can round up to a whole second without stretching the recording',()=>{
  assert.ok(sameVideoDuration(187.16,188));
  assert.equal(sameVideoDuration(187.16,188.01),false);
  assert.equal(sameVideoDuration(187.16,189),false);
  assert.equal(sameVideoDuration(187.16,186),false);
  const timing=videoTiming(new TimeMap(bars,15),entry,'Test');
  assert.deepEqual(timing?.template.times,anchors.map(a=>a.seconds));
});

test('only an explicitly linked video and the identical score can use the current audio revision',async()=>{
  assert.equal(linkedVideo(entry,scoreId,undefined,link),video);
  assert.equal(linkedVideo(entry,scoreId,audio,link),undefined);
  assert.equal(linkedVideo(entry,audio,undefined,link),undefined);
  assert.equal(linkedVideo(entry,scoreId,undefined,link.replace(video,'abcdefghijk')),undefined);
  assert.equal(linkedVideo({...entry,recordingId:'youtube.abcdefghijk'},scoreId,undefined,link),undefined);
  await assert.rejects(fetchMarkers(async()=>[{...entry,videoIds:[]}],entry,video));
  const timing=await fetchMarkers(async(_,body)=>{
    assert.deepEqual(body,{version:1,id:entry.id,scoreId,recordingId:audio});
    return [entry];
  },entry,video);
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const data=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage(data)});
  try{
    const records=timingRecords(song,timing,entry.duration);
    assert.deepEqual([...records.keys()],[prefix+id+'.reference']);
    const map=new TimeMap(bars,14.21);
    const reference=videoReference(storage(records),scoreId,id,[],map)!;
    assert.equal(reference.version,2);
    assert.deepEqual(reference.template.times,anchors.map(a=>a.seconds));
    assert.deepEqual(reference.template.uncertain,[2]);
    assert.ok(reference.anchors.every(a=>a.confidence!==undefined));
    assert.equal(videoReference(storage(records),scoreId,id,[],new TimeMap(bars,17)),undefined);
    assert.equal(videoReference(storage(records),scoreId,id,[],new TimeMap(bars.slice(1),14.21)),undefined);
    data.set(prefix+id,JSON.stringify([{bar:1,seconds:3}]));
    assert.equal(timingRecords(song,timing,entry.duration).size,0);
    records.set(prefix+id,data.get(prefix+id)!);
    assert.equal(videoReference(storage(records),scoreId,id,[],map),undefined);
  }finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('switching a saved song reuses only one compatible local take and respects resetting the grid',()=>{
  const map=new TimeMap(bars,14.2),other='c'.repeat(64);
  const data=new Map([[prefix+audio,JSON.stringify(anchors)],[prefix+audio+'.label','Demo.mp3 · 0:14.16'],
    [prefix+other,JSON.stringify(anchors)],[prefix+other+'.duration','14.3']]);
  const load=(ids:string[])=>videoReference(storage(data),scoreId,id,ids,map);
  assert.equal(load([]),undefined);
  assert.equal(load([audio,other]),undefined);
  data.set(prefix+other+'.duration','120');
  assert.deepEqual(load([audio,other])?.template.times,anchors.map(a=>a.seconds));
  data.set(prefix+id,'[]');
  assert.equal(load([audio]),undefined);
  assert.equal(load([other]),undefined);
});

test('a shorter encoding can end at the last boundary without moving earlier bars',()=>{
  const map=new TimeMap(bars,12.37);
  const result=videoTiming(map,{duration:12.4,anchors},'recording');
  assert.deepEqual(result?.template.times,[.35,3.4,7.8,9.3,12.37]);
  assert.equal(anchors.at(-1)?.seconds,12.4);
  assert.equal(map.hasSync,false);
});

test('manual video search checks the source again and never auto-applies the suggestion',async()=>{
  const profile={version:1 as const,scoreId,recordingId:id,title:'',duration:14.2,
    structure:new Uint16Array(8),sound:new Int8Array()};
  const controller=new AbortController();
  let linked=true,requests=0;
  const service=connectCommunity('https://community.example','',controller.signal,async(url,options)=>{
    requests++;
    const body=JSON.parse(String(options?.body));
    assert.equal(new Headers(options?.headers).get('Authorization'),null);
    if(String(url).endsWith('/search')){
      assert.deepEqual(body,{version:1,query:video,page:0});
      return Response.json({items:[entry],more:false});
    }
    assert.deepEqual(body,{version:1,scoreId,recordingId:audio});
    return Response.json([{...entry,videoIds:linked?[video]:[]}]);
  });
  const matches=rankMatches(profile,bars,await service.linkedRecording(profile));
  assert.equal(matches.length,1);
  assert.equal(matches[0].automatic,false);
  assert.deepEqual(matches[0].template?.times,anchors.map(a=>a.seconds));
  assert.equal(matches[0].candidate.recordingId,audio);
  const shorter={...profile,duration:12.37};
  const candidate={...matches[0].candidate,duration:12.4};
  const fit=rankMatches(shorter,bars,[candidate]);
  assert.equal(fit[0]?.anchors.at(-1)?.seconds,12.37);
  assert.deepEqual(rankMatches(profile,bars,[candidate]),[]);
  assert.deepEqual(rankMatches(shorter,bars,[{...candidate,videoIds:[]}]),[]);
  linked=false;
  assert.deepEqual(await service.linkedRecording(profile),[]);
  assert.deepEqual(await service.linkedRecording({...profile,duration:25}),[]);
  controller.abort();
  assert.deepEqual(await service.linkedRecording(profile),[]);
  assert.equal(requests,5);
});
