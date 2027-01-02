import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {recordingTimeline,playbackTargetsFor} from '../src/notation/score.ts';
import {TimeMap} from '../src/sync/sync.ts';
import {cursorPoints,cursorAt,nearestOccurrence,recordingTargets} from '../src/sync/recording-cursor.ts';
import {sections} from '../src/playback/sections.ts';

const settings=new at.Settings();
const score=at.importer.ScoreLoader.loadAlphaTex(String.raw`\tempo 120
\track "Test" \staff{tabs} \tuning (E4 B3 G3 D3 A2 E2)
\ro 0.6.4 r.4 0.5.2 | \rc 2 0.4.1 | 0.3.1`,settings);
const lookup=recordingTimeline(score,settings);
const bars=[...lookup.masterBars.map(b=>b.start),lookup.masterBars.at(-1)!.end]
  .map(t=>({time:lookup.tickToTime(t)/1000,label:''}));
const map=new TimeMap(bars,15);
map.pin(0,1);
map.pin(2,5);
map.pin(4,10);
const points=cursorPoints(score.tracks[0].staves[0],lookup,map);
test('note clicks use the closest repeat and mapped tempo',()=>{
  const beat=points[2].beat;
  assert.equal(nearestOccurrence(points,beat,0)?.seconds,2);
  assert.equal(nearestOccurrence(points,beat,6)?.seconds,6.25);
  assert.equal(cursorAt(points,6.25),beat);
});
test('rest positions and display lead do not change the actual seek time',()=>{
  assert.equal(cursorAt(points,1.7)?.isRest,true);
  assert.equal(cursorAt(points,1.97+.04),points[2].beat);
  assert.equal(nearestOccurrence(points,points[2].beat,1.97)?.seconds,2);
});

test('recorded repeats advance both cursor and targets without duplicating practice sections',()=>{
  const performance=new TimeMap(bars,18);
  performance.restore(bars.map(({time},bar)=>({bar,seconds:time+1+(bar?4:0),confidence:.9,
    ...(bar?{}:{repeatBar:true,extraBars:2})})));
  const points=cursorPoints(score.tracks[0].staves[0],lookup,performance);
  const raw=playbackTargetsFor(score,0,lookup);
  const targets=recordingTargets(raw,performance);
  assert.deepEqual(targets.slice(0,7).map(t=>t.time),[1,2,3,4,5,6,7]);
  assert.deepEqual(targets.slice(0,6).map(t=>t.duration),[.5,1,.5,1,.5,1]);
  assert.equal(targets[6].leadTime,5);
  const blocks=sections(targets,18);
  assert.equal(blocks.length,lookup.masterBars.length);
  assert.equal(blocks[0].indices.length,6);
  for(const start of [1,3,5]){
    assert.equal(cursorAt(points,start),targets[0].data);
    assert.equal(cursorAt(points,start+.7)?.isRest,true);
    assert.equal(nearestOccurrence(points,targets[1].data,start+.8)?.seconds,start+1);
  }
  assert.equal(cursorAt(points,7),targets[6].data);
});
