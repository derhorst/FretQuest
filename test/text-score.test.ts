import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {textScore,estimatedScores,showChordLengths} from '../player/src/notation/text-score.ts';
import {importSong} from '../player/src/notation/import-score.ts';
import {targetsFor,recordingTimeline,alignmentEvents} from '../player/src/notation/score.ts';
import {align,estimateTimeline} from '../player/src/sync/align.ts';
import {splitFiles} from '../player/src/library/file-drop.ts';

test('ASCII tabs preserve strings, dropped tuning, multi-digit frets, legato and simultaneous attacks',()=>{
  const text=['e|0-2h3p2-|10/12---|','B|1-------|--------|','G|--------|--------|','D|--------|--------|','A|--------|--------|','D|0-------|--------|'].join('\r\n');
  const score=textScore(text);
  const hits=targetsFor(score,0);
  assert.deepEqual(hits[0].notes,[38,60,64]);
  assert.equal(hits[0].strum,"tab");
  assert.equal(hits[1].strum,undefined);
  assert.deepEqual(hits.slice(1).map(t=>t.notes[0]),[66,67,66,74,76]);
  assert.deepEqual(hits.filter(t=>t.legato).map(t=>t.notes[0]),[67,66,76]);
  assert.equal(score.masterBars.length,2);
});
test('sheet pairs chord rows with lyrics and honors explicit bars',()=>{
  const score=textScore('[Verse 1]\nC     Am\nHallo Welt\n| Dm G7 | C |');
  assert.equal(score.masterBars.length,4);
  const hits=targetsFor(score,0);
  assert.deepEqual(hits.map(t=>t.chord),['C','Am','Dm','G7','C']);
  assert.deepEqual(hits.slice(0,2).map(t=>t.data.text),['Hallo','Welt']);
  assert.ok(hits.every(hit=>hit.strum==="symbol"));
  assert.equal(hits[3].tick-hits[2].tick,1920);
});
test('ChordPro metadata, custom chords, slash bass and capo survive file import',async()=>{
  const text='{title: Test}\n{artist: Demo}\n{capo: 2}\n{tempo: 110}\n{define: Beispiel frets x 0 2 2 1 0}\n[Beispiel]Hell [D/F#]wach';
  const score=await importSong(new TextEncoder().encode(text),undefined,'demo.Cho');
  assert.equal(score.title,'Test');assert.equal(score.artist,'Demo');assert.equal(score.tempo,110);
  assert.ok(estimatedScores.has(score));
  assert.deepEqual(targetsFor(score,0).map(t=>t.notes[0]),[47,44]);
  for(const name of ['demo.txt','demo.tab','demo.chopro','demo.chordpro','demo.crd','demo.cho','demo.pro']){
    const file=new File([text],name);
    assert.equal(splitFiles([new File([],'demo.mp3'),file]).score,file);
  }
});
test('malformed sheets and incomplete tabs give readable errors',()=>{
  for(const text of ['hello world','e|--0--|','| C Z9 |','{capo: 90}\nC']) assert.throws(()=>textScore(text));
});
test('estimated chord clock scales to audio, keeps pins and matches nonuniform changes',()=>{
  const score=textScore('C Am D G');
  const lookup=recordingTimeline(score,new at.Settings());
  const events=alignmentEvents(score,lookup);
  const bars=[...events.map(e=>e.time),4*240/90].map(time=>({time,label:''}));
  const fixed=[{bar:2,seconds:2.2}];
  const req=estimateTimeline({estimated:true,events,bars,duration:4,id:'demo',fixed});
  assert.equal(req.bars.at(-1)?.time,4);
  const positions=[0,.9,2.2,3.15,4];
  const f=new Float32Array(80*13);
  events.forEach((e,i)=>{
    const pcs=new Set(e.notes.map(n=>n%12));
    for(let j=Math.round(20*positions[i]);j<Math.round(20*positions[i+1]);j++){
      for(const pc of pcs) f[j*13+pc]=1/Math.sqrt(pcs.size);
      if(j===Math.round(20*positions[i])) f[j*13+12]=1;
    }
  });
  const result=align(req,f);
  assert.equal(result.length,5);
  result.forEach((a,i)=>assert.ok(Math.abs(a.seconds-positions[i])<.12));
  assert.deepEqual(result[2],fixed[0]);
});
test('mixed sheets count repeated tabs once per pass and reuse explicit bar grouping',()=>{
  const text=['Tuning: E A D G B EKey: AmCapo: No capo','[Intro]','Am    C',
    'e|0---|0---|','B|1---|1---|','G|2---|0---|','D|2---|2---| x2','A|0---|3---|','E|----|----|',
    '| Am C | G |','[Verse 1]','Am  C   G','one two three','| h Hammer-on'].join('\n');
  const score=textScore(text);
  assert.equal(score.masterBars.length,8);
  const hits=targetsFor(score,0);
  assert.deepEqual(hits.slice(-3).map(t=>t.data.text),['one','two','three']);
  assert.equal(hits[0].notes[0],45);
});

test('only chord symbols without written bar lines have flexible timing',()=>{
  for(const [text,free] of [['C   G',true],['[C]one [G]two',true],['| C | G |',false]] as const){
    const score=textScore(text);
    const events=alignmentEvents(score,recordingTimeline(score,new at.Settings()));
    assert.equal(events.length,2);
    assert.ok(events.every(e=>e.untimed===free));
  }
});

import {TimeMap} from '../player/src/sync/sync.ts';
test('unequal free chord lengths render as dotted whole and half without changing playback ticks',()=>{
  const map=new TimeMap([0,2,4].map(time=>({time,label:String(time)})),140);
  map.restore([130.440,134.621,136.015].map((seconds,bar)=>({seconds,bar})));
  const score=textScore('C G');
  const beats=score.tracks[0].staves[0].bars.map(b=>b.voices[0].beats[0]);
  const ticks=beats.map(b=>b.absolutePlaybackStart);
  assert.ok(showChordLengths(score,map));
  assert.deepEqual(score.masterBars.map(m=>m.timeSignatureNumerator),[6,2]);
  assert.deepEqual(beats.map(b=>[b.duration,b.dots]),[[1,1],[2,0]]);
  assert.deepEqual(beats.map(b=>b.absolutePlaybackStart),ticks);
  assert.equal(showChordLengths(score,map),false);
  assert.ok(showChordLengths(score,null));
  assert.deepEqual(beats.map(b=>[b.duration,b.dots]),[[1,0],[1,0]]);
  assert.equal(showChordLengths(textScore('| C | G |'),map),false);
});

test('all half-beat splits preserve two attacks, ties and the original tick grid',()=>{
  const score=textScore('C G');
  const map=new TimeMap([0,2,4].map(time=>({time,label:String(time)})),8);
  const voices=score.tracks[0].staves[0].bars.map(b=>b.voices[0]);
  for(let units=1;units<16;units++){
    map.restore([0,units/2,8].map((seconds,bar)=>({seconds,bar,confidence:.9})));
    showChordLengths(score,map);
    assert.deepEqual(targetsFor(score,0).map(t=>t.tick),[0,3840]);
    voices.forEach((v,i)=>{
      const expected=i?16-units:units;
      const m=v.bar.masterBar;
      assert.equal(m.timeSignatureNumerator*8/m.timeSignatureDenominator,expected);
      assert.equal(v.beats.at(-1)!.displayEnd,expected*480);
      for(const beat of v.beats.slice(1)){
        assert.ok(beat.notes.length && beat.notes.every(n=>n.isTieDestination&&n.tieOrigin?.tieDestination===n));
      }
    });
  }
  showChordLengths(score,null);
  assert.deepEqual(voices.map(v=>v.beats.length),[1,1]);
  assert.equal(voices[0].beats[0].nextBeat,voices[1].beats[0]);
});
