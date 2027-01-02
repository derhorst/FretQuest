import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {writeMidi,type MidiEvent} from 'midi-file';
import {importScore} from '../src/notation/import-score.ts';
import {fretboardFor,listTracks,targetsFor,playbackTargetsFor,recordingTimeline} from '../src/notation/score.ts';
import {Settings} from '@coderline/alphatab';
import {EXAMPLE_TEX} from '../src/notation/example.ts';
import {splitFiles} from '../src/library/file-drop.ts';

const encode=(value:string)=>new TextEncoder().encode(value);
const xml=`<score-partwise version="3.1"><work><work-title>Test</work-title></work>
<part-list><score-part id="P1"><part-name>Melodie</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>4</divisions>
<time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>quarter</type></note>
<note><rest/><duration>12</duration><type>half</type><dot/></note></measure></part></score-partwise>`;

test('Guitar Pro keeps capo and bass tunings separate',()=>{
  const score=importScore(Uint8Array.from(readFileSync('test/fixtures/capo.gp')));
  assert.deepEqual(listTracks(score).map(t=>[t.strings,t.playable]),[[6,true],[4,true]]);
  assert.deepEqual(score.tracks.map(track=>track.staves[0].capo),[2,0]);
});

test('recording transposition adjusts microphone targets once and preserves the written grip',()=>{
  const score=importScore(Uint8Array.from(readFileSync('test/fixtures/capo.gp')));
  const staff=score.tracks[0].staves[0];
  const lookup=recordingTimeline(score,new Settings());
  const written=targetsFor(score,0)[0];
  for(const shift of [0,2,-3]){
    const board=fretboardFor(staff,shift);
    assert.equal(board.uniformCapo,Math.max(0,staff.capo+shift));
    const target=playbackTargetsFor(score,0,lookup,shift)[0];
    assert.deepEqual(target.notes,written.notes.map(n=>n+shift));
    assert.deepEqual(target.grip,written.grip);
    assert.deepEqual(target.notes,targetsFor(score,0,0,shift)[0].notes);
    assert.equal(target.notes[0],board.tuning[0]+board.uniformCapo!);
  }
  assert.equal(staff.capo,2);
  assert.deepEqual(targetsFor(score,0)[0].notes,written.notes);
});

test('MusicXML without tablature receives the correct sounding fret',()=>{
  const score=importScore(encode(xml));
  assert.equal(score.title,'Test');
  assert.equal(listTracks(score)[0].playable,true);
  const target=targetsFor(score,0)[0];
  assert.deepEqual(target.notes,[64]);
  assert.deepEqual(target.positions,[{string:5,fret:0}]);
  assert.equal(listTracks(importScore(encode(xml.replace('>4</octave>', '>1</octave>'))))[0].playable,false);
});
test('MIDI chord and rest keep attacks, pitch and tempo',()=>{
  const on=(noteNumber:number,deltaTime=0):MidiEvent=>({type:'noteOn',channel:0,noteNumber,velocity:80,deltaTime});
  const off=(noteNumber:number,deltaTime=0):MidiEvent=>({type:'noteOff',channel:0,noteNumber,velocity:0,deltaTime});
  const bytes=writeMidi({header:{format:0,numTracks:1,ticksPerBeat:480},tracks:[[
    {type:'setTempo',microsecondsPerBeat:600000,deltaTime:0},on(40),on(47),on(52),off(40,480),off(47),off(52),on(64,480),off(64,480),{type:'endOfTrack',deltaTime:0}
  ]]});
  const score=importScore(Uint8Array.from(bytes));
  assert.equal(score.tempo,100);
  const targets=targetsFor(score,0);
  assert.deepEqual(targets.map(t=>t.notes),[[40,47,52],[64]]);
  assert.deepEqual(targets.map(t=>t.tick),[0,1920]);
});
test('alphaTex and new drop extensions',()=>{
  assert.equal(listTracks(importScore(encode(EXAMPLE_TEX)))[0].playable,true);
  for(const ext of ['mid','midi','mxl','musicxml','xml','tef','capx','atex']){
    assert.ok(splitFiles([new File([], 'test.'+ext)]).score);
  }
});
