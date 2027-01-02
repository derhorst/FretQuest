import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchRecording} from '../src/sync/recording-match.ts';
import {checkPickedGaps,pickingCues,refinePicking,restoreOpening,uncheckedGap} from '../src/sync/picking.ts';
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

test('only play a picked bar again if every extra pass matches its pitches, order and attacks',()=>{
  for(const kind of ['once','twice','silence','sustain','scrambled','other','missing second']){
    const extra=kind==='once'?1:2;
    const {req,audio,flux}=example(2,2*extra);
    const start=9;
    for(let n=1;n<=extra;n++){
      const t=start+2*n;
      if(kind==='silence'||(n===2 && kind==='missing second'))continue;
      audio.copyWithin(t*20*13,start*20*13,(start+2)*20*13);
      if(kind!=='sustain')flux.copyWithin(t*200,start*200,(start+2)*200);
      if(kind==='scrambled'||kind==='other')for(let j=0;j<40;j++){
        const from=(start*20+(j+10)%40)*13;
        const to=(t*20+j)*13;
        if(kind==='scrambled')audio.copyWithin(to,from,from+12);
        else {audio.fill(0,to,to+12);audio[to+11]=1;}
      }
    }
    const anchors:Anchor[]=req.bars.map(({time},bar)=>({bar,seconds:1+time+(bar>=5?2*extra:0),confidence:.88}));
    anchors[4].extraBars=extra;
    const times=anchors.map(a=>a.seconds);
    checkPickedGaps(pickingCues(req,2),anchors,audio,flux);
    const map=new TimeMap(req.bars,req.duration);
    map.restore(cleanTiming({anchors}).anchors);
    const confirmed=kind==='once'||kind==='twice';
    assert.deepEqual(map.anchors.map(a=>a.seconds),times);
    assert.equal(map.anchors[4].repeatBar,confirmed,kind);
    assert.equal(uncheckedGap(map.anchors[4],map.anchors[5]),false);
    assert.equal(map.recordingGaps().length,confirmed?0:1,kind);
    assert.equal(map.repeatedBars().get(4)?.count,confirmed?extra+1:undefined,kind);
    if(confirmed){
      const fresh:Anchor[]=times.map((seconds,bar)=>({bar,seconds,confidence:.88}));
      const match=matchRecording({...req,manualTranspose:2},audio);
      refinePicking(match.timeline,fresh,audio,flux);
      assert.equal(fresh[4].repeatBar,true);
      assert.equal(fresh[4].extraBars,extra);
    }
  }
});

test('saved gap review leaves manual boundaries and existing decisions alone',()=>{
  const {req,audio,flux}=example(0,2);
  const point={bar:4,seconds:9,extraBars:1,confidence:.6},next={bar:5,seconds:13,confidence:.8};
  for(const anchors of [[point,{bar:5,seconds:13}],[{...point,repeatBar:true},next],[point,{...next,uncertain:true}]]){
    const original=structuredClone(anchors);
    checkPickedGaps(pickingCues(req),anchors,audio,flux);
    assert.deepEqual(anchors,original);
  }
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

test('explicit capo overrides inference, including no capo and a capo already in the score',()=>{
  const {req,audio}=example(2);
  for(const manualTranspose of [0,2,-1]){
    const match=matchRecording({...req,manualTranspose},audio);
    assert.deepEqual(match.timeline.events[0].notes,[48+manualTranspose]);
    assert.equal(match.transpose,0);
  }
  const written={...req,events:req.events.map(e=>({...e,notes:e.notes.map(n=>n+2)}))};
  const match=matchRecording({...written,manualTranspose:0},audio);
  assert.deepEqual(match.timeline.events[0].notes,[50]);
  assert.equal(match.anchors[0].seconds,1);
});

test('pick the earliest complete opening figure, keeping different intros and pinned starts intact',()=>{
  const {req,audio,flux}=example(0);
  const extended={...req,duration:req.duration+4};
  for(const kind of ['repeated','different','silence','pinned']){
    const frames=new Float32Array(extended.duration*20*13);
    const attacks=new Float32Array(extended.duration*200);
    frames.set(audio,4*20*13);
    attacks.set(flux,4*200);
    if(kind!=='silence')for(const sec of [1,3]){
      frames.set(audio.slice(20*13,60*13),sec*20*13);
      attacks.set(flux.slice(200,600),sec*200);
      if(kind==='different')for(let j=sec*20;j<(sec+2)*20;j++){
        frames.fill(0,j*13,j*13+12);
        frames[j*13+11]=1;
      }
    }
    const anchors:Anchor[]=req.bars.map(({time},bar)=>({bar,seconds:5+time,confidence:.85}));
    if(kind==='pinned')anchors[0]={bar:0,seconds:5};
    refinePicking(extended,anchors,frames,attacks);
    assert.equal(anchors[0].seconds,kind==='repeated'?1:5,kind);
    assert.equal(anchors[0].extraBars,kind==='repeated'?2:undefined,kind);
    assert.equal(anchors[0].repeatBar,kind==='repeated'?true:undefined,kind);
    assert.equal(anchors[1].seconds,7);
    assert.equal(anchors.at(-1)?.seconds,29);
  }
});

test('extra passes of an opening pattern precede the next written bar, without a gap',()=>{
  const {req,audio,flux}=example(0);
  const extended={...req,duration:req.duration+4};
  for(let i=0;i<8;i++)req.events[8+i].notes=req.events[i].notes;
  const frames=new Float32Array(extended.duration*20*13);
  const attacks=new Float32Array(extended.duration*200);
  frames.set(audio,4*20*13);
  attacks.set(flux,4*200);
  for(const sec of [1,3,7]){
    frames.set(audio.slice(20*13,60*13),sec*20*13);
    attacks.set(flux.slice(200,600),sec*200);
  }
  const anchors:Anchor[]=req.bars.map(({time},bar)=>({bar,seconds:5+time,confidence:.85}));
  refinePicking(extended,anchors,frames,attacks);
  const map=new TimeMap(req.bars,extended.duration);
  map.restore(cleanTiming({anchors}).anchors);
  assert.deepEqual(map.anchors.slice(0,4).map(a=>a.seconds),[1,7,9,11]);
  assert.deepEqual(map.repeatedBars().get(0),{start:1,span:2,count:3});
  assert.equal(map.media(1),2);
  assert.equal(map.media(3),8);
  assert.deepEqual(map.recordingGaps(),[]);
  assert.throws(()=>cleanTiming({anchors:[{bar:0,seconds:0,repeatBar:true,confidence:.5}]}));
});

test('only upgrade old automatic opening grids when the written figures match',()=>{
  const {req}=example(0);
  const map=new TimeMap(req.bars,req.duration+4);
  const anchors:Anchor[]=[{bar:0,seconds:1,confidence:.9},{bar:1,seconds:3,confidence:.6,extraBars:2},
    {bar:2,seconds:9,confidence:.8}];
  map.restore(anchors);
  restoreOpening(map,req.events);
  assert.deepEqual(map.anchors,anchors);
  for(let i=0;i<8;i++)req.events[8+i].notes=req.events[i].notes;
  map.restore([{bar:0,seconds:1},...anchors.slice(1)]);
  restoreOpening(map,req.events);
  assert.equal(map.anchors[1].seconds,3);
  map.restore(anchors);
  restoreOpening(map,req.events);
  assert.deepEqual(map.anchors.map(a=>a.seconds),[1,7,9]);
  assert.equal(map.repeatedBars().get(0)?.count,3);
  assert.deepEqual(map.recordingGaps(),[]);
});
