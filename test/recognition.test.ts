import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GuitarAnalyzer,WaitModePractice,TempoModePractice,type PracticeTarget} from '../src/engine/index.ts';
import {recognitionOptions} from '../src/audio/recognition.ts';
import {strictMatcher} from '../src/drills/chord-drill.ts';
import {mix,pluck,strum} from './synth.ts';

const levels=['relaxed','normal','strict'] as const;

// Give each judge the exact same attacks and spectral data.
function play(samples:Float32Array,target:PracticeTarget){
  const analyzer=new GuitarAnalyzer({sampleRate:48000});
  const wait=levels.map(level=>new WaitModePractice(strictMatcher(analyzer),[target],recognitionOptions(level)));
  const tempo=levels.map(level=>new TempoModePractice(analyzer,[{...target,time:.1}],recognitionOptions(level)));
  for(let i=0;i<samples.length;i+=128){
    for(const frame of analyzer.push(samples.subarray(i,i+128))){
      for(const judge of wait)judge.process(frame);
      for(const judge of tempo)judge.process(frame,frame.time);
    }
  }
  for(const judge of tempo)judge.end();
  return {wait:wait.map(j=>j.finished),tempo:tempo.map(j=>j.results[0]==='onTime')};
}

test('normal keeps the original scoring rules and strict enforces intonation across both modes',()=>{
  assert.deepEqual(recognitionOptions('normal'),{});
  for(const [detuneCents,result] of [
    [0,[true,true,true]],[35,[true,true,false]],[100,[false,false,false]]
  ] as const){
    const samples=strum([64],{at:.1,duration:.72,detuneCents});
    assert.deepEqual(play(samples,{notes:[64]}),{wait:result,tempo:result});
  }
});

test('the same extra string is judged by level, a second strong attack still fails',()=>{
  for(const [level,result] of [
    [.15,[true,true,false]],[.35,[true,false,false]],[1,[false,false,false]]
  ] as const){
    const samples=mix([64,59].map((note,i)=>({
      at:.1,samples:pluck(note,{amplitude:(i?level:1)*.12,duration:.7})
    })));
    assert.deepEqual(play(samples,{notes:[64]}),{wait:result,tempo:result});
  }
});

test('relaxed chords can omit an octave doubling but cannot change a minor third to major',()=>{
  const notes=[40,47,52,55,59,64];
  const chord=(played:number[])=>play(strum(played,{at:.1,duration:.72}),{notes});
  assert.deepEqual(chord([40,52,55,59,64]).wait,[true,false,false]);
  assert.deepEqual(chord([40,47,52,56,59,64]).wait,[false,false,false]);
  assert.deepEqual(chord([40,47,52,59,64]).wait,[false,false,false]);
});

test('chord symbols and ASCII strums check strict intonation and foreign tones',()=>{
  const notes=[48,52,55,60,64];
  for(const strumType of ['symbol','tab'] as const){
    const chord=(played:number[],detuneCents=0)=>
      play(strum(played,{at:.1,duration:.72,detuneCents}),{notes,strum:strumType}).tempo;
    assert.deepEqual(chord(notes),[true,true,true]);
    assert.deepEqual(chord(notes,34),[true,true,false]);
    assert.deepEqual(chord([...notes,58]),[true,true,false]);
  }
});
