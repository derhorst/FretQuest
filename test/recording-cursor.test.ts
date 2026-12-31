import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {recordingTimeline} from '../player/src/notation/score.ts';
import {TimeMap} from '../player/src/sync/sync.ts';
import {cursorPoints,cursorAt,nearestOccurrence} from '../player/src/sync/recording-cursor.ts';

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
