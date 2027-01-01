import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StrumGesture} from '../src/audio/strum-next.ts';
import {GuitarAnalyzer,Fretboard} from '../src/engine/index.ts';
import {playStrings} from './strings.ts';

test('Weiter requires quiet followed by a loud chord and triggers only once',()=>{
  const board=new Fretboard();
  const audio=new Float32Array(48000*4);
  // Mute the strings after the final exercise chord, then strum twice.
  audio.set(playStrings(board,[{shape:'022000',at:.12},{shape:'022000',at:.45}],{tail:.45}));
  audio.set(playStrings(board,[{shape:'x32010',at:.2},{shape:'022000',at:.55}]),48000*2);

  const input=new GuitarAnalyzer({sampleRate:48000});
  const gesture=new StrumGesture();
  const clicks=input.push(audio).filter(f=>gesture.process(f));
  assert.equal(clicks.length,1);
  assert.ok(clicks[0].time>2.2 && clicks[0].time<2.55);
});

test('quiet strums, single notes, clicks and interrupted input do not advance',()=>{
  for(const kind of ['quiet','single','click','gap']){
    const gesture=new StrumGesture();
    for(let i=0;i<100;i++)gesture.process({time:i/100,levelDb:-60,onset:false,polyphonic:false});
    assert.ok(gesture.ready);
    for(let i=0;i<50;i++){
      assert.equal(gesture.process({time:(kind==='gap'?2:1)+i/100,onset:i===0,
        levelDb:kind==='quiet'||(kind==='click'&&i>3)?-40:-18,polyphonic:kind!=='single'}),false);
    }
    assert.equal(gesture.ready,false);
  }
});

test('a clipped attack still works after the input gain drops, but a single loud string does not',()=>{
  for(const shape of ['022000','x32010','0xxxxx','xxxxx0']){
    const audio=playStrings(new Fretboard(),[{at:1.04,shape}],{tail:.7});
    for(let i=0;i<audio.length;i++){
      const gain=i<48000*1.12?20:.18;
      audio[i]=Math.max(-1,Math.min(1,audio[i]*gain));
    }
    const gesture=new StrumGesture();
    const frames=new GuitarAnalyzer({sampleRate:48000}).push(audio);
    assert.equal(frames.filter(frame=>gesture.process(frame)).length,shape.includes('xxxxx')?0:1,shape);
  }
});

test('the mute meter follows the gesture and a loud strum tolerates late, intermittent chord estimates',()=>{
  const gesture=new StrumGesture();
  const send=(i:number,levelDb:number,polyphonic=false,onset=false)=>gesture.process({time:i/100,levelDb,polyphonic,onset});
  for(let i=0;i<=40;i++)send(i,-60);
  assert.equal(gesture.phase,'mute');
  assert.ok(gesture.progress>.5 && gesture.progress<.6);
  send(41,-30);
  assert.equal(gesture.progress,0);
  for(let i=42;i<=120;i++)send(i,-60);
  assert.equal(gesture.phase,'ready');
  assert.equal(gesture.progress,1);
  send(121,-40);
  send(122,-5,false,true);
  assert.equal(gesture.phase,'checking');
  for(let i=123;i<=160;i++)assert.equal(send(i,-35,i===157||i===159),false);
  assert.equal(send(161,-35,true),true);
  assert.equal(gesture.progress,0);
});

test('a rejected attack explains the retry until the next mute',()=>{
  for(const level of [-10,-2]){
    const gesture=new StrumGesture();
    for(let i=0;i<=200;i++)gesture.process({time:i/100,levelDb:i<100?-60:level,onset:i===100,polyphonic:false});
    assert.equal(gesture.phase,level===-2?'hot':'missed');
    for(let i=201;i<=280;i++)gesture.process({time:i/100,levelDb:-60,onset:false,polyphonic:false});
    assert.equal(gesture.phase,'ready');
  }
});
