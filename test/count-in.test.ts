import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countPattern,countIn} from '../player/src/audio/count-in.ts';

test('song count follows synced tempo, speed, metre and pickups',()=>{
  assert.deepEqual(countPattern(4,4,2.2,.5,120),{beats:4,interval:1.1});
  assert.deepEqual(countPattern(3,4,1.5,1,120),{beats:3,interval:.5});
  assert.deepEqual(countPattern(6,8,1.5,1,120),{beats:2,interval:.75});
  assert.deepEqual(countPattern(4,4,.5,1,120),{beats:4,interval:.5});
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
