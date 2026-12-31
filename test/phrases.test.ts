import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkPhrases} from '../player/src/course/phrases.ts';
import {refineAttacks,transients} from '../player/src/sync/align.ts';
import {TimeMap,type Anchor} from '../player/src/sync/sync.ts';
import {project} from '../player/src/sync/guide.ts';

// Synthetic feature frames only. Model a poor DTW fit extending from the
// repeated section into the last phrase, then check against known times.
function fixture(period:number,change:number,tempo=1){
  const first=9, end=first+period*4, count=end+4;
  const bars=Array.from({length:count+1},(_,i)=>({label:String(i+1),time:i}));
  const key=(i:number)=>i<first ? 9 : i<end ? (i-first)%period : 6+i-end;
  const events=bars.slice(0,-1).flatMap((b,i)=>[0,.25,.5,.75].map(offset=>({
    time:b.time+offset,duration:.25,notes:[60+key(i)],attack:true
  })));
  const start=1;
  const target=start+(end+change)*tempo;
  const duration=target+4*tempo+2;
  const audio=new Float32Array(Math.ceil(duration*20)*13);
  for(let i=0;i<count+change;i++){
    const pitch=i<end+change?key(i):key(i-change);
    for(let j=0;j<20;j++){
      const frame=Math.round(20*start+(i*20+j)*tempo);
      audio[frame*13+pitch]=1;
      if(j%5===0) audio[frame*13+12]=1;
    }
  }
  const anchors:Anchor[]=bars.map((_,bar)=>{
    const progress=Math.max(0,Math.min(1,(bar-first)/(end-first)));
    const wrong=bar<=end ? change*progress*.65 : change*.65-(bar-end)*.04;
    return {bar,seconds:start+(bar+wrong)*tempo,confidence:.7};
  });
  const run=()=>checkPhrases(bars,events,anchors,audio,20,13,duration);
  return {run,bars,anchors,duration,target,end,first};
}

for(const period of [1,2,3]){
  test('recovers the next phrase without losing any bars, period '+period,()=>{
    const f=fixture(period,-2*period);
    f.run();
    assert.ok(Math.abs(f.anchors[f.end].seconds-f.target)<.06);
    assert.ok(f.anchors[f.first].uncertain);
    const map=new TimeMap(f.bars,f.duration);
    map.restore(JSON.parse(JSON.stringify(f.anchors)));
    assert.equal(map.anchors.length,f.bars.length);
    assert.equal(map.anchors.filter(a=>a.uncertain).length,period*4);
    assert.ok(map.anchors.every((a,i)=>!i||a.seconds>map.anchors[i-1].seconds));
    const transferred=project({name:'test',local:true,times:map.anchors.map(a=>a.seconds),
      uncertain:map.anchors.filter(a=>a.uncertain).map(a=>a.bar)},map,[]);
    assert.deepEqual(transferred.anchors.map(a=>a.uncertain),map.anchors.map(a=>a.uncertain));
  });
}
test('manual position inside ambiguous passage prevents a conflicting refit',()=>{
  const f=fixture(2,-4);
  delete f.anchors[f.first+2].confidence;
  const saved=structuredClone(f.anchors);
  f.run();
  assert.deepEqual(f.anchors,saved);
});

test('a written tempo change without an alignment error remains intact',()=>{
  const f=fixture(2,0);
  for(const a of f.anchors){
    const t=a.bar<=f.first ? a.bar : f.first+(a.bar-f.first)*.65;
    f.bars[a.bar].time=t;
    a.seconds=1+t;
  }
  const before=structuredClone(f.anchors);
  f.run();
  assert.deepEqual(f.anchors,before);
});

test('fine attack positioning respects pins and bars starting with rests',()=>{
  const pcm=new Float32Array(22050*5);
  for(const t of [.02,1.02,2.02,3.02]) pcm[Math.ceil(t*22050)]=1;
  const bars=[0,1,2,3,4].map(time=>({time,label:String(time)}));
  const events=[0,1,3].map(time=>({time,attack:true,duration:.5,notes:[60]}));
  const anchors:Anchor[]=bars.map(({time},bar)=>({bar,seconds:time,confidence:.7}));
  delete anchors[1].confidence;
  refineAttacks({bars,duration:5,events,fixed:[],id:'attacks'},anchors,transients(pcm));
  assert.deepEqual(anchors.map(a=>a.seconds),[.02,1,2,3.02,4]);
});
