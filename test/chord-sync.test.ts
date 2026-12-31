import {test} from 'node:test';
import assert from 'node:assert/strict';
import {refineChords,refineSheetPulse,refineFreeChanges} from '../player/src/sync/chord-sync.ts';
import type {Anchor} from '../player/src/sync/sync.ts';

const bars=Array.from({length:9},(_,i)=>({label:String(i),time:i*2}));
const events=bars.slice(0,-1).map(({time},i)=>({
  time,duration:2,notes:[48+i,52+i,55+i],attack:true
}));
const req={events,bars,duration:16,fixed:[],id:'exercise'};
// Known changes every two seconds, no onset signal to help the matcher.
const audio=new Float32Array(16*20*13);
for(const event of events) for(let j=0;j<40;j++){
  for(const pitch of event.notes) audio[(event.time*20+j)*13+pitch%12]=1/Math.sqrt(3);
}
const flux=new Float32Array(16*200);
function early():Anchor[]{
  return bars.map(({time},bar)=>({bar,seconds:time-(bar>0&&bar<8 ? .12 : 0),confidence:.8}));
}
test('chord changes correct early bar lines without percussion',()=>{
  const points=early();
  refineChords(req,points,audio,flux);
  for(const point of points) assert.ok(Math.abs(point.seconds-bars[point.bar].time)<.055,JSON.stringify(point));
});
test('user pins and uncertain repetitions stay fixed, with all bars in order',()=>{
  const points=early();
  delete points[2].confidence;
  points[5].uncertain=true;
  const before=structuredClone(points);
  refineChords(req,points,audio,flux);
  for(const i of [0,2,4,5,6,8]) assert.deepEqual(points[i],before[i]);
  assert.equal(points.length,bars.length);
  assert.ok(points.every((p,i)=>p.bar===i&&(!i||p.seconds>points[i-1].seconds)));
});
test('single notes retain the existing melodic alignment',()=>{
  const points=early();
  refineChords({...req,events:events.map(e=>({...e,notes:e.notes.slice(0,1)}))},points,audio,flux);
  assert.deepEqual(points,early());
});
test('silent sections are not moved to fit the surrounding tempo',()=>{
  const points=early();
  refineChords(req,points,new Float32Array(audio.length),flux);
  assert.deepEqual(points,early());
});
test('sheet pulse repairs an isolated offbeat only with attack evidence and without a pin',()=>{
  const points:Anchor[]=bars.map(({time},bar)=>({bar,seconds:time,confidence:.85}));
  points[4].seconds-=.25;
  const sheet={...req,estimated:true};
  const signal=new Float32Array(flux.length);
  assert.equal(refineSheetPulse(sheet,points,signal),0);
  signal[1602]=1;
  assert.equal(refineSheetPulse(req,points,signal),0);
  assert.equal(refineSheetPulse(sheet,points,signal),1);
  assert.equal(points[4].seconds,8.01);
  delete points[4].confidence;
  points[4].seconds=7.75;
  assert.equal(refineSheetPulse(sheet,points,signal),0);
});

test('untimed chord sheets allow six plus two beats in either order with harmonic and onset evidence',()=>{
  const sheet={...req,estimated:true,events:events.slice(0,2).map(e=>({...e,untimed:true})),bars:bars.slice(0,3)};
  for(const boundary of [1,3]){
    const points=()=>sheet.bars.map(({time},bar)=>({bar,seconds:time,confidence:.85}));
    const chroma=new Float32Array(4*20*13);
    const attacks=new Float32Array(4*200);
    for(let i=0;i<80;i++)for(const n of sheet.events[i<boundary*20?0:1].notes)chroma[i*13+n%12]=.55;
    assert.equal(refineFreeChanges(sheet,points(),chroma,attacks),0);
    attacks[boundary*200]=1;
    const anchors=points();
    assert.equal(refineFreeChanges(sheet,anchors,chroma,attacks),1);
    assert.deepEqual(anchors.map(a=>a.seconds),[0,boundary,4]);
    assert.equal(refineFreeChanges({...sheet,events:events.slice(0,2)},points(),chroma,attacks),0);
    const pinned:Anchor[]=points();
    delete pinned[1].confidence;
    assert.equal(refineFreeChanges(sheet,pinned,chroma,attacks),0);
    assert.equal(refineFreeChanges(sheet,points(),new Float32Array(chroma.length),attacks),0);
  }
});

test('repeated anticipations need a corroborating pulse, harmony and an unpinned change',()=>{
  const sheet={...req,estimated:true,bars:bars.slice(0,5),events:events.slice(0,4).map((e,i)=>
    ({...e,untimed:true,notes:events[i%2].notes}))};
  const chroma=new Float32Array(8*20*13);
  const attacks=new Float32Array(8*200);
  const run=(pin=false)=>{
    const points:Anchor[]=sheet.bars.map(({time},bar)=>({bar,seconds:time,confidence:.85}));
    if(pin)delete points[1].confidence;
    refineFreeChanges(sheet,points,chroma,attacks);
    return points.map(p=>p.seconds);
  };
  for(let f=0;f<160;f++){
    for(const n of sheet.events[f%80<45?0:1].notes)chroma[f*13+n%12]=.55;
  }
  for(const start of [0,4]){
    for(const offset of [1.5,2,2.25])attacks[(start+offset)*200]=1;
  }
  assert.deepEqual(run(),[0,2.25,4,6.25,8]);
  attacks[500]=.9;
  assert.deepEqual(run(),[0,2.25,4,6.25,8]);
  attacks[1300]=.3;
  assert.deepEqual(run(),[0,2.5,4,6.5,8]);
  assert.deepEqual(run(true),[0,2,4,6.25,8]);
});
