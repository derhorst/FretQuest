import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passes, markerTime, scoreOffset } from '../player/src/sync/score-markers.ts';
import { TimeMap, peaks } from '../player/src/sync/sync.ts';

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

test('score markers keep repeat passes separate and cannot cross manual pins',()=>{
  assert.deepEqual([...passes([0,1,2,1,2,3])],[[0,[0]],[1,[1,3]],[2,[2,4]],[3,[5]]]);
  const map=new TimeMap(bars,12);
  map.restore([{bar:1,seconds:3},{bar:2,seconds:6,confidence:.6},{bar:3,seconds:9}]);
  assert.equal(markerTime(map,2,1),3.001);
  assert.equal(markerTime(map,2,11),8.999);
  assert.equal(markerTime(map,2,6.0102),6.01);
  assert.equal(markerTime(map,0,-1),0);
  assert.equal(markerTime(map,4,14),12);
});

test('score marker displacement survives saving, reloading and further edits',()=>{
  const map=new TimeMap(bars,12);
  map.restore([{bar:2,seconds:6.25,confidence:.85}]);
  const offset=()=>{
    const a=map.anchors[0];
    return scoreOffset(a.seconds,a.scoreOrigin!,45,50);
  };
  map.pin(2,6.45,true);
  map.restore(JSON.parse(JSON.stringify(map.anchors)));
  assert.equal(Math.round(offset()),40);
  map.pin(2,6.35,true);
  assert.equal(Math.round(offset()),20);
  map.pin(2,6.15);
  assert.equal(Math.round(offset()),-20);
  map.pin(2,7,true);
  assert.equal(offset(),50);
  map.restore([]);
  map.pin(2,6.1,true);
  assert.equal(Math.round(offset()),20);
});

test('wave zoom keeps the pointed time stationary and clamps both ends', async()=>{
  const {waveWidth,zoomScroll}=await import('../player/src/sync/wave-zoom.ts');
  assert.equal(waveWidth(800,180,0),800);
  assert.equal(waveWidth(800,180,1),1600);
  assert.equal(waveWidth(800,180,12),180000);
  assert.equal(waveWidth(800,.5,4),800);
  assert.equal(zoomScroll(1600,800,.25,200),200);
  assert.equal(zoomScroll(3200,800,.25,250),550);
  assert.equal(zoomScroll(800,800,.9,200),0);
  assert.equal(zoomScroll(1600,800,0,200),0);
});
