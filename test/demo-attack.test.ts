import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TempoModePractice} from '../src/engine/practice.ts';

test('scripted chords keep their own target even with a late strum close to the next beat',()=>{
  const notes=[45,52,57,60];
  const run=new TempoModePractice({match(){throw Error('unexpected audio match');}},
    [0,.18,.36,.54].map(time=>({notes,time})));
  run.demoAttack(0,notes,.16);
  run.demoAttack(1,notes,.18);
  run.demoAttack(2,[],.36);
  run.demoAttack(3,[45,52,58,60],.54);
  assert.deepEqual(run.results,['late','onTime','missed','wrong']);
  assert.deepEqual(run.demoAttack(2,notes,.36),[]);
  assert.equal(run.end().at(-1)?.type,'finished');
  run.reset();
  run.demoAttack(0,notes,.08,.5);
  assert.equal(run.results[0],'late');
});
