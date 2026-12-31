import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fretboard,GuitarAnalyzer,WaitModePractice } from '../src/engine/index.ts';
import { exercise,shapes,chordTarget,strictMatcher } from '../src/drills/chord-drill.ts';
import { strum,mix } from './synth.ts';

const board=new Fretboard();

test('chord drills preserve pairs, single shapes and distinct consecutive random chords',()=>{
  assert.equal(exercise('pair','Am','C',board).map(t=>t.data).join(''),'AmC'.repeat(5));
  assert.ok(exercise('single','G','C',board).every(t=>t.data==='G'));
  assert.ok(exercise('mix','C','G',board).every((t,i,list)=>!i || t.data!==list[i-1].data));
});

test('each of the displayed fingerings is playable and passes spectral verification',()=>{
  const sampleRate=48000;
  for(const name of shapes.keys()){
    const target=chordTarget(name,board);
    for(const p of target.positions) assert.ok(p.fret===0 ? !p.finger : p.finger && p.finger<=4,name);
    const input=new GuitarAnalyzer({sampleRate,fretboard:board});
    const judge=new WaitModePractice(strictMatcher(input),[target]);
    const samples=strum(target.notes,{sampleRate,duration:.85,at:.1});
    for(let i=0;i<samples.length;i+=128){
      for(const frame of input.push(samples.subarray(i,i+128))) judge.process(frame);
    }
    assert.equal(judge.hits,1,name);
  }
});

test('wrong major third is rejected, then Em and C advance the pair',()=>{
  const sampleRate=48000;
  const input=new GuitarAnalyzer({sampleRate,fretboard:board});
  const judge=new WaitModePractice(strictMatcher(input),exercise('pair','Em','C',board));
  const parts=['E','Em','C'].map((name,i)=>({at:.1+i,samples:strum(chordTarget(name,board).notes,{sampleRate,duration:.75,at:0})}));
  const samples=mix(parts,{sampleRate,duration:3.1});
  for(let i=0;i<samples.length;i+=128){
    for(const frame of input.push(samples.subarray(i,i+128))) judge.process(frame);
  }
  assert.equal(judge.misses,1);
  assert.equal(judge.hits,2);
});
