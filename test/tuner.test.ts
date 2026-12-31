import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reading} from '../player/src/audio/tuner.ts';
import {midiToFrequency} from 'fretted';
const standard=[40,45,50,55,59,64];
test('auto tuner distinguishes both E strings and reports pitch direction',()=>{
  for(const [string,note] of standard.entries()){
    for(const cents of [-36,-5,0,5,21]){
      assert.deepEqual(reading(midiToFrequency(note+cents/100),standard),{string,cents,good:Math.abs(cents)<=5});
    }
  }
});
test('manual selection stays on the intended string, Drop D changes the reference',()=>{
  const d=midiToFrequency(38);
  assert.equal(reading(d,standard,0).cents,-200);
  assert.equal(reading(d,[38,...standard.slice(1)]).good,true);
  assert.equal(reading(midiToFrequency(64),standard,0).good,false);
});
