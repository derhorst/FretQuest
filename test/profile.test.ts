import test from 'node:test';
import assert from 'node:assert/strict';
import {track,day,dayKey,profile,stopTracking,recommendations,forgetActivity,safeLink,read,prefs,recognition} from '../src/progress/profile.ts';
import {scalePattern,scaleTex,scaleId,positionsFor,scales} from '../src/scales/scales.ts';
import {songDetails} from '../src/library/song-stats.ts';

test('a fresh profile uses relaxed note and chord recognition',()=>{
  assert.equal(prefs.recognition,'relaxed');
  assert.equal(recognition.allowMissingDoubling,true);
  assert.equal(recognition.tolerance,50);
});

test('Progress combines modes, caps challenge rewards and excludes idle time',t=>{
  const data=new Map<string,string>();
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)
  }});
  t.after(()=>{
    stopTracking();
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else Reflect.deleteProperty(globalThis,'localStorage');
  });
  const now=new Date(2026,1,1,12);
  let time=now.getTime();
  t.mock.method(Date,'now',()=>time);
  const a='chords.html',b='frets.html';
  for(let i=0;i<20;i++){track('A','hit',a);time+=1000;}
  track('A','perfect',a);
  track('B','miss',b);time+=40000;
  track('B','hit',b);
  track('B','finish',b);
  track('B','perfect',b);
  assert.equal(day().ms,20000);
  assert.equal(day().hits,21);
  assert.equal(day().errors,1);
  assert.equal(profile().streak,1);
  assert.equal(profile().xp,30);
  assert.equal(recommendations()[0].label,'B');
  assert.equal(read('dailyXP',0),30);
  forgetActivity(b);
  assert.deepEqual(recommendations(),[]);
  assert.equal(read('resume',null),null);
  assert.equal(profile().xp,30);
  assert.equal(dayKey(now,-1),'2026-01-31');
  assert.equal(safeLink('javascript:void(0)'),false);
  assert.ok(safeLink('practice.html?scales&exercise=1'));
});

test('All adjacent box transitions are ascending without missing steps or octave jumps',()=>{
  for(const name of ['Major','Minor pentatonic'])for(let root=0;root<12;root++){
    const ids=new Set<string>();
    for(const box of positionsFor(name)){
      ids.add(scaleId(root,name,1,'both',undefined,box));
      const steps=scalePattern(root,name,1,box);
      const pitches=steps.map(s=>[0,64,59,55,50,45,40][+s[0]]+Number(s.slice(1)));
      const expected=Array.from({length:pitches.at(-1)!-pitches[0]+1},(_,i)=>i+pitches[0])
        .filter(m=>scales.get(name)!.includes((m-root)%12));
      assert.deepEqual(pitches,expected);
      assert.ok(steps.every(s=>Number(s.slice(1))<=24));
      assert.ok(!scaleTex(root,name,1,'both',60,undefined,box).includes('undefined'));
    }
    assert.equal(ids.size,9);
  }
});
test('Song cards report actual tuning and capo and estimate difficulty from density',()=>{
  assert.deepEqual(songDetails([40,45,50,55,59,64],2,10,10,80),{tuning:'Standard',capo:2,difficulty:1});
  assert.equal(songDetails([38,45,50,55,59,64],0,160,10,150).difficulty,3);
});
