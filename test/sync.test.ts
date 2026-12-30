import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TimeMap, peaks } from '../player/src/sync.ts';

const bars = [0,3,6,9,12].map((time,i)=>({time,label:String(i+1)}));

test('one anchor shifts the whole score and further anchors stretch only their intervals', () => {
  const map = new TimeMap(bars,16);
  assert.equal(map.media(3),3);
  assert.ok(map.pin(0,1.5));
  assert.equal(map.media(6),7.5);
  assert.ok(map.pin(2,8.5));
  assert.ok(map.pin(4,14.5));
  assert.equal(map.media(3),5);
  assert.equal(map.media(9),11.5);
  assert.ok(map.pin(2,7.5));
  assert.equal(map.media(9),11);
  const restored = new TimeMap(bars,16);
  restored.restore(JSON.parse(JSON.stringify(map.anchors)));
  assert.equal(restored.media(9),11);
});

test('rejects crossed, invalid and out-of-range markers without losing existing work', () => {
  const map = new TimeMap(bars,10);
  assert.equal(map.media(12),10);
  map.pin(1,2);
  map.pin(3,8);
  for (const [bar,time] of [[1,-1],[0,2],[4,12],[5,9],[2,8],[2,NaN],[3,1]]) assert.equal(map.pin(bar,time),false);
  assert.throws(()=>map.restore([{bar:1,seconds:4},{bar:2,seconds:2}]));
  assert.equal(map.media(3),2);
  assert.equal(map.media(9),8);
});

test('waveform retains both stereo channels, negative peaks and final partial bucket', () => {
  const channels = [new Float32Array([0,-1,0,0,0]),new Float32Array([0,0,2,0,-0.5])];
  assert.deepEqual([...peaks({sampleRate:800,length:5,numberOfChannels:2,getChannelData:i=>channels[i]})],[.5,1,.25]);
});

test('reset and empty stored grids require sync, one manual or automatic anchor is preserved',()=>{
  const map=new TimeMap(bars,16);
  assert.equal(map.hasSync,false);
  map.restore([{bar:0,seconds:1}]);
  assert.equal(map.hasSync,true);
  map.restore([]);
  assert.equal(map.hasSync,false);
  map.restore([{bar:0,seconds:1,confidence:.85}]);
  assert.equal(map.hasSync,true);
});
