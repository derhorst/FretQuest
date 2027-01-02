import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchRecording} from '../src/sync/recording-match.ts';
import {refinePicking} from '../src/sync/picking.ts';
import {TimeMap,type Anchor} from '../src/sync/sync.ts';
import {cleanTiming} from '../src/studio/transfer.ts';
import {recordingCountPattern} from '../src/audio/count-in.ts';

// Artificial pitch classes with an uneven, non-symmetric distribution.
function example(shift:number,gap=0){
  const pitches=[0,4,0,9,0,1,7,9,4,0,4,0];
  const bars=Array.from({length:13},(_,i)=>({label:String(i),time:i*2}));
  const events=Array.from({length:96},(_,i)=>({
    time:i/4,duration:.25,notes:[48+pitches[(i*5+Math.floor(i/8))%pitches.length]],attack:true
  }));
  const duration=26+gap,audio=new Float32Array(duration*20*13),flux=new Float32Array(duration*200);
  for(const event of events){
    const t=1+event.time+(event.time>=10?gap:0);
    flux[t*200]=1;
    audio[t*20*13+12]=1;
    for(let i=0;i<5;i++)audio[(t*20+i)*13+(event.notes[0]+shift)%12]=1;
  }
  return {req:{bars,events,duration,fixed:[],id:'test'},audio,flux};
}

test('recording pitch follows the music, preserving the original score and manual markers',()=>{
  for(const shift of [0,2,4,-1,-3]){
    const {req,audio}=example(shift);
    const fixed=[{bar:4,seconds:9.003}];
    const original=structuredClone(req);
    const match=matchRecording({...req,fixed},audio);
    assert.equal(match.transpose,shift);
    assert.deepEqual(match.anchors[4],fixed[0]);
    assert.deepEqual(req,original);
    assert.equal(match.timeline.events[0].notes[0],req.events[0].notes[0]+shift);
    assert.equal(matchRecording(match.timeline,audio).transpose,0);
  }
});

test('ambiguous and silent chroma cannot trigger a capo',()=>{
  const {req,audio}=example(2);
  assert.equal(matchRecording(req,audio.fill(0)).transpose,0);
  for(let i=0;i<audio.length;i+=13)audio[i+2]=audio[i+8]=Math.SQRT1_2;
  assert.equal(matchRecording(req,audio).transpose,0);
  assert.equal(matchRecording({...req,events:req.events.map(e=>({...e,notes:[48]}))},audio).transpose,0);
});

test('extra audio between picked phrases leaves all score events at playing tempo',()=>{
  const {req,audio,flux}=example(2,4);
  const match=matchRecording(req,audio);
  assert.equal(match.picked,true);
  const anchors:Anchor[]=req.bars.map(({time},bar)=>({bar,seconds:1+time+(bar>=5?4:0),confidence:.88}));
  anchors[4].seconds+=.65;
  anchors[5].seconds-=.65;
  anchors[8]={bar:8,seconds:21.003};
  refinePicking(match.timeline,anchors,audio,flux);
  assert.deepEqual(anchors[8],{bar:8,seconds:21.003});
  assert.deepEqual(anchors.filter(a=>a.extraBars).map(a=>[a.bar,a.extraBars]),[[4,2]]);
  const map=new TimeMap(req.bars,req.duration);
  map.restore(cleanTiming({anchors}).anchors);
  assert.equal(map.recordingGaps().length,1);
  assert.ok(Math.abs(map.recordingGaps()[0].from-11)<.04);
  for(const e of req.events){
    const expected=1+e.time+(e.time>=10?4:0);
    assert.ok(Math.abs(map.media(e.time)-expected)<.04);
  }
  assert.ok(map.pin(5,14.95));
  assert.deepEqual(map.recordingGaps(),[]);
  assert.ok(Math.abs(map.media(9)-(map.media(8)+14.95)/2)<1e-6);
});

test('extra recording bars survive project transfer and keep the count-in at the local tempo',()=>{
  const timing=cleanTiming({transpose:3,anchors:[{bar:0,seconds:1,extraBars:1,confidence:.6},{bar:1,seconds:5.4,confidence:.9}]});
  const map=new TimeMap([{time:0,label:'start'},{time:2,label:'end'}],8);
  map.restore(timing.anchors);
  assert.equal(timing.transpose,3);
  assert.equal(map.media(1),2.1);
  assert.equal(map.media(2),5.4);
  assert.ok(map.media(2.1)>5.4);
  const bar={masterBar:{timeSignatureNumerator:4,timeSignatureDenominator:4,tempoAutomations:[]}};
  assert.equal(recordingCountPattern(map,[bar],3,1,120)?.interval,.55);
  assert.throws(()=>cleanTiming({...timing,transpose:1.2}));
  assert.throws(()=>cleanTiming({...timing,anchors:[{bar:0,seconds:1,extraBars:-1}]}));
});

test('a slower picked bar with matching attacks is not mistaken for extra audio',()=>{
  const {req,audio,flux}=example(0,2);
  audio.fill(0,9*20*13,13*20*13);
  flux.fill(0,9*200,13*200);
  for(const e of req.events.slice(32,40)){
    const t=9+(e.time-8)*2;
    flux[t*200]=1;
    audio[t*20*13+12]=1;
    for(let i=0;i<10;i++)audio[(t*20+i)*13+e.notes[0]%12]=1;
  }
  const anchors:Anchor[]=req.bars.map(({time},bar)=>({bar,seconds:1+time+(bar>=5?2:0),confidence:.88}));
  refinePicking(req,anchors,audio,flux);
  assert.ok(anchors.every(a=>!a.extraBars));
  assert.ok(Math.abs(anchors[5].seconds-anchors[4].seconds-4)<.05);
});
