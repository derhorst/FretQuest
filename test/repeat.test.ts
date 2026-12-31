import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TimeMap} from '../player/src/sync/sync.ts';
import {repeatChoice,restoreChoice,makePracticeVersion,detectSections,offsetAt,extendedSamples} from '../player/src/sync/repeat.ts';
import {practiceWave} from '../player/src/sync/splice.ts';

function fixture(){
  const bars=Array.from({length:18},(_,i)=>({label:String(i+1),time:i*2}));
  const map=new TimeMap(bars,28);
  const events=bars.slice(0,-1).map((b,i)=>({time:b.time,notes:[60+i%2],attack:true,duration:1}));
  map.restore(bars.map((b,i)=>({bar:i,seconds:i<4?b.time:i<14?8+(i-4)*1.2:b.time-8,
    confidence:.5,uncertain:i>=4 && i<14})));
  return {map,events};
}

test('repeating a complete phrase restores original tempo without modifying stored sync',()=>{
  const {map,events}=fixture();
  const before=JSON.stringify(map.anchors);
  const sections=detectSections(map,events);
  assert.deepEqual(sections,[{first:4,end:14,missing:4,period:2}]);
  const version=makePracticeVersion(map,sections);
  assert.deepEqual(version.replays,[{from:8,to:16}]);
  assert.equal(version.map.duration,36);
  for(const b of map.bars) assert.equal(version.map.media(b.time),b.time);
  assert.equal(JSON.stringify(map.anchors),before);
  assert.equal(offsetAt(15.99,version.replays),0);
  assert.equal(offsetAt(16,version.replays),8);
  assert.equal(offsetAt(24,version.replays),8);
});

test('rejects invalid counts, fixed positions inside the range and unrelated bars',()=>{
  const {map,events}=fixture();
  const section={first:4,end:14,missing:4};
  for(const missing of [0,-1,1.5,NaN,10]) assert.throws(()=>makePracticeVersion(map,[{...section,missing}]));
  assert.throws(()=>makePracticeVersion(map,[section,section]));
  map.pin(6,10.4);
  assert.throws(()=>makePracticeVersion(map,[section]));
  assert.deepEqual(detectSections(map,events.map((e,i)=>({...e,notes:[48+i]}))),[]);
});

test('several extra passes and disjoint sections have one monotonic exercise clock',()=>{
  const bars=Array.from({length:13},(_,i)=>({time:i,label:String(i)}));
  const map=new TimeMap(bars,8);
  map.restore([0,1,1.25,1.5,1.75,2,3,4,5,5.5,6,7,8].map((seconds,bar)=>({seconds,bar,confidence:.5})));
  const plan=makePracticeVersion(map,[{first:1,end:5,missing:3},{first:8,end:10,missing:1}]);
  assert.deepEqual(plan.map.anchors.map(a=>a.seconds),bars.map(b=>b.time));
  const peaks=Float32Array.from([0,1,2,3,4,5,6,7]);
  assert.deepEqual([...extendedSamples(peaks,8,plan.replays)],[0,1,1,1,1,2,3,4,5,5,6,7]);
});

test('temporary stereo wave inserts actual samples, accurate length and intact continuation',async()=>{
  const left=Float32Array.from({length:4000},(_,i)=>i/5000);
  const wave=practiceWave({numberOfChannels:2,sampleRate:1000,length:left.length,
    getChannelData:c=>c?left.map(v=>-v):left},[{from:1,to:2}]);
  const pcm=new DataView(await wave.arrayBuffer());
  assert.equal(pcm.byteLength,44+5000*4);
  assert.equal(pcm.getUint32(40,true),5000*4);
  for(const [out,source] of [[999,999],[2000,1000],[2950,1950],[3000,2000],[3999,2999],[4999,3999]]){
    assert.equal(pcm.getInt16(44+out*4,true),Math.round(left[source]*32767));
    assert.equal(pcm.getInt16(46+out*4,true),Math.round(-left[source]*32767));
  }
});

test('repeat preserves the pickup before a downbeat and does not double the outgoing attack',async()=>{
  const samples=new Float32Array(4000);
  samples[985]=.8;
  samples[1990]=.6;
  const wave=practiceWave({numberOfChannels:1,sampleRate:1000,length:samples.length,
    getChannelData:()=>samples},[{from:1,to:2}]);
  const pcm=new Int16Array(await wave.arrayBuffer(),44);
  assert.equal(pcm.length,5000);
  assert.equal(pcm[1985],pcm[985]);
  assert.ok(pcm[1985]>0);
  assert.equal(pcm[1990],0);
  assert.equal(pcm[2990],Math.round(.6*32767));
});

test('repeat choice honors original and requires matching automatic sections',()=>{
  const {map,events}=fixture();
  const plan=makePracticeVersion(map,detectSections(map,events));
  const saved=repeatChoice(plan);
  assert.equal(restoreChoice(saved,map,plan),plan);
  for(const value of [null,'original','invalid']) assert.equal(restoreChoice(value,map,plan),undefined);
  assert.equal(restoreChoice(saved,map),undefined);
});

test('manual repeat is rebuilt from original anchors and rejected after a moved cut',()=>{
  const {map}=fixture();
  const plan=makePracticeVersion(map,[{first:4,end:14,missing:4}]);
  const saved=repeatChoice(plan);
  assert.deepEqual(restoreChoice(saved,map)?.replays,plan.replays);
  map.anchors[4].seconds+=.3;
  assert.equal(restoreChoice(saved,map),undefined);
});
