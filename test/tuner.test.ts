import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reading,TunerTracker} from '../src/audio/tuner.ts';
import {GuitarAnalyzer,midiToFrequency} from 'fretted';
import {mix,pluck} from './synth.ts';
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

function tune(sampleRate:number,notes:number[],picks:number[][],manual=-1){
  const analyzer=new GuitarAnalyzer({sampleRate});
  const tracker=new TunerTracker();
  const audio=mix(picks.map(([midi,at,level=1,detuneCents=0])=>({
    at,samples:pluck(midi,{sampleRate,duration:1.15-at,amplitude:.11*level,detuneCents})
  })),{duration:1.35,sampleRate});
  const readings=[];
  for(let i=0;i<audio.length;i+=128){
    for(const frame of analyzer.push(audio.subarray(i,i+128))){
      const value=tracker.process(frame,analyzer.spectralPeaks,notes,manual);
      if(value!==undefined)readings.push({time:frame.time,value});
    }
  }
  return readings;
}

test('tuner follows a softer new string over the previous one, including detuning',()=>{
  for(const [sampleRate,shift,first,second,cents] of [
    [48000,0,4,5,0],[44100,0,4,5,18],[48000,0,4,5,-43],
    [44100,-1,4,5,0],[48000,0,5,4,0]
  ]){
    const notes=standard.map(n=>n+shift);
    const readings=tune(sampleRate,notes,[[notes[first],.05],[notes[second],.45,.2,cents]]);
    assert.equal(readings.find(r=>r.time>=.3)?.value?.string,first);
    const settled=readings.filter(r=>r.time>.62 && r.time<1.1);
    // The UI needs six consecutive readings within five cents to check the string.
    assert.ok(settled.length>=6);
    for(const {value} of settled){
      assert.equal(value?.string,second);
      assert.ok(Math.abs(value.cents-cents)<3);
      assert.equal(value.good,cents===0);
    }
    assert.equal(readings.at(-1)?.value,null);
  }
});

test('tuner respects manual selection and does not award simultaneous or harmonic notes',()=>{
  const both=[[59,.05],[64,.05]];
  const manual=tune(48000,standard,both,5).filter(r=>r.time>.2 && r.time<1);
  assert.ok(manual.length>=6 && manual.every(r=>r.value?.string===5 && r.value.good));
  const auto=tune(48000,standard,both);
  assert.ok(!auto.some(r=>r.value?.good));
  const low=tune(48000,standard,[[40,.05]]);
  assert.ok(low.some(r=>r.value?.good));
  assert.ok(low.every(r=>!r.value || r.value.string===0));
});
