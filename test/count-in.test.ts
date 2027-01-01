import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countLabel,countPattern,countIn,recordingCountPattern,midiCountPattern,scheduleClick} from '../src/audio/count-in.ts';
import {TimeMap} from '../src/sync/sync.ts';

test('song count follows synced tempo, speed, metre and pickups',()=>{
  assert.deepEqual(countPattern(4,4,2.2,.5,120),{beats:4,interval:1.1});
  assert.deepEqual(countPattern(3,4,1.5,1,120),{beats:3,interval:.5});
  assert.deepEqual(countPattern(6,8,1.5,1,120),{beats:2,interval:.75});
  assert.deepEqual(countPattern(4,4,.5,1,120),{beats:4,interval:.5});
});

test('resuming a recording counts a full local bar at the paused position',()=>{
  const map=new TimeMap([0,2,3.5,5,6.5].map(time=>({time,label:String(time)})),10);
  map.restore([1,3,5.25,7,7.25].map((seconds,bar)=>({bar,seconds})));
  const bars=[[4,4],[3,4],[6,8],[3,4]].map(([timeSignatureNumerator,timeSignatureDenominator],i)=>({
    masterBar:{timeSignatureNumerator,timeSignatureDenominator,
      tempoAutomations:i===1?[{ratioPosition:0,value:80}]:[]}
  }));
  const resume=(seconds:number,speed=1)=>recordingCountPattern(map,bars,seconds,speed,120);
  assert.deepEqual(resume(0),{beats:4,interval:.5});
  assert.deepEqual(resume(3),{beats:3,interval:.75});
  assert.deepEqual(resume(4.5,.5),{beats:3,interval:1.5});
  assert.deepEqual(resume(6),{beats:2,interval:.875});
  assert.deepEqual(resume(7.1),{beats:3,interval:.75});
  assert.deepEqual(resume(9),{beats:3,interval:.75});
});

test('recording starts on the next downbeat unless cancelled',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const times:number[]=[],shown:number[]=[];
  const ctx={
    currentTime:0,
    createOscillator:()=>({frequency:{},connect:()=>({connect(){}}),start(time:number){times.push(time);},stop(){}}),
    createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}})
  } as unknown as AudioContext;
  let plays=0;
  const start=()=>countIn(ctx,countPattern(4,4,2,1,120),beat=>shown.push(beat),()=>plays++);
  start();
  assert.deepEqual(times,[.05,.55,1.05,1.55]);
  t.mock.timers.tick(2049);
  assert.deepEqual(shown,[1,2,3,4]);
  assert.equal(plays,0);
  t.mock.timers.tick(1);
  assert.equal(plays,1);
  const cancel=start();
  t.mock.timers.tick(100);
  cancel();
  t.mock.timers.tick(3000);
  assert.equal(plays,1);
  assert.equal(shown.length,5);
});

test('MIDI count-ins follow the active meter, repeats, mid-bar tempo changes and speed',()=>{
  const bars=[[4,4],[3,4],[6,8],[4,4]].map(([timeSignatureNumerator,timeSignatureDenominator],i)=>({
    start:i*4000,masterBar:{timeSignatureNumerator,timeSignatureDenominator},
    tempoChanges:i===1?[{tick:4800,tempo:120}]:[]
  }));
  assert.deepEqual(midiCountPattern(bars,0,1,60),{beats:4,interval:1});
  assert.deepEqual(midiCountPattern(bars,4000,1,60),{beats:3,interval:1});
  assert.deepEqual(midiCountPattern(bars,5000,1,60),{beats:3,interval:.5});
  assert.deepEqual(midiCountPattern(bars,9000,.5,60),{beats:2,interval:1.5});
  assert.deepEqual(midiCountPattern(bars,12000,2,60),{beats:4,interval:.25});
  assert.equal(midiCountPattern([],0,1,60),undefined);
  assert.equal(countLabel(0,4),'0 / 4');
  assert.equal(countLabel(2,3),'2 / 3');
});

test('the click volume scales both the downbeat and the remaining beats',()=>{
  const peaks:number[]=[];
  const ctx={
    createOscillator:()=>({frequency:{},connect:()=>({connect(){}}),start(){},stop(){}}),
    createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(peak:number){peaks.push(peak);},exponentialRampToValueAtTime(){}}})
  } as unknown as AudioContext;
  for(const volume of [undefined,35,100]){
    scheduleClick(ctx,0,true,volume);
    scheduleClick(ctx,1,false,volume);
  }
  assert.ok(peaks[0]>peaks[1]&&peaks[1]>.22);
  assert.equal(peaks[2],peaks[0]/2);
  assert.equal(peaks[3],peaks[1]/2);
  assert.ok(peaks[4]<1&&peaks[4]>peaks[0]&&peaks[5]>peaks[1]);
});
