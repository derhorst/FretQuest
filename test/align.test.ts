import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { align, features } from '../src/sync/align.ts';
import { TimeMap } from '../src/sync/sync.ts';

const wasm = new WebAssembly.Instance(new WebAssembly.Module(
  readFileSync(new URL('../pages-dist/dist/spectrum.wasm',import.meta.url)))).exports;
const bars = [0,2,4,6,8].map(time=>({time,label:String(time)}));
const duration=10;
const events=Array.from({length:16},(_,i)=>({time:i*.5,duration:.5,notes:[60+(i*7)%11],attack:true}));
const req={events,bars,duration,fixed:[],id:'test'};
const pcm = new Float32Array(22050*duration);
const positions=[1,3,5.4,7,9];
for (const [i,e] of events.entries()) {
  const b=Math.floor(i/4), length=(positions[b+1]-positions[b])/4;
  const start=Math.round((positions[b]+i%4*length)*22050);
  for (let j=0;j<length*22050;j++) pcm[start+j]=.6*Math.cos(2*Math.PI*440*2**((e.notes[0]-69)/12)*j/22050);
}
const data=features(pcm,wasm);

test('import preview computes the same pitches, attacks and markers as the WASM player',()=>{
  const progress:number[]=[];
  const preview=features(pcm,undefined,value=>progress.push(value));
  assert.deepEqual(progress,[10,20,30,40,50,60,70,80,90]);
  assert.deepEqual(preview,data);
  assert.deepEqual(align(req,preview),align(req,data));
  assert.throws(()=>features(new Float32Array(22050)),/attacks/);
});

test('WASM chroma and DTW locate a lead-in, changing tempo and trailing silence',()=>{
  const results=align(req,data);
  assert.equal(results.length,bars.length);
  for(const a of results) assert.ok(Math.abs(a.seconds-positions[a.bar])<=.11, JSON.stringify(results));
});
test('manual anchors survive recalculation, storage and corrections across proposed bars',()=>{
  const map=new TimeMap(bars,duration);
  const fixed=[{bar:0,seconds:1.021},{bar:2,seconds:5.415}];
  map.restore(JSON.parse(JSON.stringify(align({...req,fixed},data))));
  assert.deepEqual(map.anchors.filter(a=>a.confidence===undefined),fixed);
  assert.ok(map.pin(4,6.8));
  assert.equal(map.anchors.find(a=>a.bar===3),undefined);
  assert.ok(map.anchors.find(a=>a.bar===1)?.confidence);
  assert.equal(map.pin(1,5.5),false);
});
test('silent recordings yield no fake alignment',()=>{
  assert.throws(()=>features(new Float32Array(22050),wasm),/attacks/);
});

test('shorter recordings retain every repeated bar in score order',()=>{
  const keys=Array.from({length:28},(_,i)=>i>=14 && i<24 ? i%2 : (i+3)%12);
  const bars=Array.from({length:keys.length+1},(_,time)=>({time,label:String(time)}));
  const events=keys.flatMap((note,i)=>[0,.25,.5,.75].map(offset=>({
    time:i+offset,duration:.25,notes:[60+note],attack:true
  })));
  const recorded=keys.filter((_,i)=>i<20 || i>=24);
  const frames=new Float32Array(recorded.length*20*13);
  recorded.forEach((key,i)=>{
    for(let j=0;j<20;j++){
      frames[(i*20+j)*13+key]=1;
      if(j%5===0) frames[(i*20+j)*13+12]=1;
    }
  });
  const request={events,bars,duration:recorded.length,fixed:[],id:'shorter'};
  const result=align(request,frames);
  assert.deepEqual(result.map(a=>a.bar),bars.map((_,i)=>i));
  assert.ok(result.every((a,i)=>!i || a.seconds>result[i-1].seconds));
  const map=new TimeMap(bars,recorded.length);
  map.restore(result);
  assert.ok(map.firstTempoAnomaly());
});
