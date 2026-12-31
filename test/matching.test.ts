import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareAudio,compareScore,fingerprint,scorePrint} from '../player/src/sync/fingerprint.ts';
import {bestMatches,match,type Candidate,type Profile} from '../player/src/sync/matching.ts';

const bars=Array.from({length:13},(_,time)=>({time,label:String(time)}));
const events=bars.slice(0,-1).map(({time})=>({time,duration:.5,notes:[40+time],attack:true}));
const structure=scorePrint(bars,events);
function signal(seed:number){
  const samples=new Float32Array(22050*12);
  for(let i=0;i<samples.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    samples[i]=(seed/4294967296-.5)*(.1+((seed>>>25)+Math.floor(i/2205)*31)%131/131);
    if(i%2205===0) samples[i]=seed%100;
  }
  return samples;
}
const pcm=signal(11);
const sound=fingerprint(pcm);
const profile:Profile={version:1,scoreId:'gp',recordingId:'mp3',duration:12,title:'Example song',structure,sound};
const entry:Candidate={...profile,id:'a',anchors:bars.map(({time})=>({bar:time,seconds:time}))};

test('level changes match, silence and unrelated recordings do not',()=>{
  assert.ok(sound.length);
  assert.ok(compareAudio(sound,fingerprint(pcm.map(x=>x*.25))).similarity>.99);
  assert.ok(compareAudio(sound,fingerprint(signal(42))).similarity<.82);
  assert.equal(fingerprint(new Float32Array(pcm.length)).length,0);
});
test('audio offset has the direction needed to transfer markers',()=>{
  const delayed=new Int8Array(sound.length+12);
  delayed.set(sound,12);
  assert.equal(compareAudio(sound,delayed).offset,.2);
  assert.equal(compareAudio(delayed,sound).offset,-.2);
});
test('GP structure ignores octaves and keeps playback order',()=>{
  assert.equal(compareScore(structure,scorePrint(bars,events.map(e=>({...e,notes:[e.notes[0]+12]})))),1);
  assert.ok(compareScore(structure,structure.slice().reverse())<.82);
  assert.equal(compareScore(structure,structure.slice(2)),0);
});
test('exact match wins and votes break ties, failed providers are isolated',async()=>{
  const results=await bestMatches(profile,bars,[{async find(){throw Error();}},{async find(){return [
    {...entry,recordingId:'ogg',id:'other'},entry,{...entry,id:'popular',votes:{up:12,down:1}},
    {...entry,anchors:[entry.anchors[0],entry.anchors[0]]}
  ];}}]);
  assert.deepEqual(results.map(r=>r.candidate.id),['popular','a','other']);
  assert.ok(results[2].automatic);
});
test('different score, metadata alone, uncertain sections and conflicts need review',async()=>{
  assert.equal(match(profile,bars,{...entry,scoreId:'other'})?.automatic,false);
  assert.equal(match(profile,bars,{...entry,recordingId:'alt',sound:new Int8Array()})?.automatic,false);
  assert.equal(match(profile,bars,{...entry,anchors:entry.anchors.map(a=>({...a,uncertain:true,confidence:1}))})?.automatic,false);
  const conflict={...entry,id:'b',anchors:entry.anchors.map(a=>({...a,seconds:a.seconds+(a.bar===5?.2:0)}))};
  const results=await bestMatches(profile,bars,[{async find(){return [entry,conflict];}}]);
  assert.equal(results[0].automatic,false);
});
