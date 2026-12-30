import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importer, Settings } from '@coderline/alphatab';
import { bestVariant, scaleId, scales, scaleTex, nextScaleRound, scaleBest } from '../player/src/scales.ts';
import { targetsFor } from '../player/src/score.ts';

function notes(root:number,name:string,count:number,direction:string){
  const score=importer.ScoreLoader.loadAlphaTex(scaleTex(root,name,count,direction,100),new Settings());
  assert.equal(score.tempo,100);
  return targetsFor(score,0).map(t=>t.notes[0]);
}
test('two octaves in all keys and patterns return to the root without duplicating the peak',()=>{
  for(let root=0;root<12;root++) for(const [name,steps] of scales){
    const base=40+(root+8)%12;
    const up=[...steps,...steps.map(n=>n+12),24].map(n=>n+base);
    assert.deepEqual(notes(root,name,2,'both'),[...up,...up.slice(0,-1).reverse()]);
  }
});
test('single octave directions and final rests',()=>{
  assert.deepEqual(notes(0,'Major',1,'up'),[48,50,52,53,55,57,59,60]);
  assert.deepEqual(notes(9,'Minor pentatonic',1,'down'),[57,55,52,50,48,45]);
});
test('two consecutive perfect rounds increase tempo, mistakes break the streak',()=>{
  const perfect={onTime:15,extra:0};
  assert.deepEqual(nextScaleRound(50,0,15,perfect),{bpm:50,clean:1,done:false});
  assert.deepEqual(nextScaleRound(50,1,15,perfect),{bpm:55,clean:0,done:false});
  for(const stats of [{onTime:14,extra:0},{onTime:15,extra:1}]){
    assert.deepEqual(nextScaleRound(55,1,15,stats),{bpm:55,clean:0,done:false});
  }
  assert.deepEqual(nextScaleRound(155,1,15,perfect),{bpm:160,clean:0,done:false});
  assert.deepEqual(nextScaleRound(160,1,15,perfect),{bpm:160,clean:0,done:true});
});

test('custom steps stop exactly at the chosen goal',()=>{
  const stats={onTime:11,extra:0};
  assert.equal(nextScaleRound(63,1,11,stats,75,7).bpm,70);
  assert.deepEqual(nextScaleRound(70,1,11,stats,75,7),{bpm:75,clean:0,done:false});
  assert.equal(nextScaleRound(75,1,11,stats,75,7).done,true);
});

test('best BPM survives slower runs and stays separate for each exercise',()=>{
  const data = new Map<string,string>();
  const storage = {
    getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,value:string)=>{data.set(key,value);}
  };
  assert.equal(scaleBest(storage,'0-Dur-1-up'),0);
  assert.equal(scaleBest(storage,'0-Dur-1-up',63),63);
  assert.equal(scaleBest(storage,'0-Dur-1-up',70),70);
  scaleBest(storage,'0-Dur-1-up',52);
  assert.equal(scaleBest(storage,'0-Dur-1-up'),70);
  assert.equal(scaleBest(storage,'0-Dur-2-up'),0);
  assert.equal(scaleBest(storage,'9-Dur-1-up'),0);
});

test('repeated scale fragments share both turning points and exclude unused degrees',()=>{
  const read=(direction:string)=>{
    const tex=scaleTex(0,'Major',1,direction,60,{first:2,last:4,passes:2});
    const score=importer.ScoreLoader.loadAlphaTex(tex,new Settings());
    return targetsFor(score,0).map(t=>t.notes[0]);
  };
  assert.deepEqual(read('both'),[50,52,53,52,50,52,53,52,50]);
  assert.deepEqual(read('down'),[53,52,50,53,52,50]);
  assert.deepEqual(read('up'),[50,52,53,50,52,53]);
});

test('record matrix recovers the fastest full variant and keeps fragment records separate',()=>{
  const data=new Map<string,string>();
  const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);}};
  scaleBest(storage,'0-Dur-1-up',72);
  scaleBest(storage,'0-Dur-2-down',85);
  const part=scaleId(0,'Major',2,'down',{first:1,last:3,passes:2});
  scaleBest(storage,part,160);
  assert.equal(scaleBest(storage,part),160);
  assert.deepEqual(bestVariant(storage,0,'Major'),{bpm:85,octaves:2,direction:'down'});
  assert.equal(bestVariant(storage,1,'Major').bpm,0);
  assert.equal(bestVariant(storage,0,'Dorisch').bpm,0);
});
