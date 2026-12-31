import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StrumGesture} from '../player/src/audio/strum-next.ts';
import {GuitarAnalyzer,Fretboard} from '../src/index.ts';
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
