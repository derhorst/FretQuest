import {test} from 'node:test';
import assert from 'node:assert/strict';
import {refineEdges} from '../player/src/sync/edge-sync.ts';
import {TimeMap,type Anchor} from '../player/src/sync/sync.ts';

function fixture(){
  const bars=Array.from({length:21},(_,i)=>({label:String(i),time:i*2}));
  const duration=35;
  const events=Array.from({length:134},(_,i)=>({time:i*.25+1.5,notes:[60+i%11],duration:.25,attack:true}));
  const audio=new Float32Array(duration*20*13),flux=new Float32Array(duration*200);
  for(const e of events){
    const t=e.time-1.5;
    flux[t*200]=1;
    for(let i=0;i<5;i++) audio[(t*20+i)*13+e.notes[0]%12]=1;
  }
  const anchors:Anchor[]=bars.map(({time},bar)=>({bar,confidence:.6,
    seconds:bar<2?bar*1.25:bar>16?30.5+(bar-16)*1.125:time-1.5}));
  return {req:{bars,duration,events,fixed:[],id:'edges'},anchors,audio,flux};
}
test('cropped lead and outro extrapolate rather than squeeze; anchors remain storable',()=>{
  const {req,anchors,audio,flux}=fixture();
  refineEdges(req,anchors,audio,flux);
  const map=new TimeMap(req.bars,req.duration);
  map.restore(anchors);
  assert.equal(map.media(1.5),0);
  assert.equal(map.media(36),34.5);
  assert.equal(map.media(40),38.5);
});
test('pins, uncertain phrases and absent evidence protect edge mappings',()=>{
  for(const guard of ['pins','phrase','silent']){
    const {req,anchors,audio,flux}=fixture();
    for(const i of [1,18]){
      if(guard==='pins') delete anchors[i].confidence;
      if(guard==='phrase') anchors[i].uncertain=true;
    }
    if(guard==='silent'){audio.fill(0);flux.fill(0);}
    const before=structuredClone(anchors);
    refineEdges(req,anchors,audio,flux);
    assert.deepEqual(anchors,before);
  }
});
