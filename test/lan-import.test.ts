import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as alphaTab from '@coderline/alphatab';
import {fileId} from '../player/src/library/file-id.ts';
import {recordingTimeline,playbackTargetsFor} from '../player/src/notation/score.ts';
import {EXAMPLE_TEX} from '../player/src/notation/example.ts';

test('LAN imports retain file IDs without Web Crypto',async()=>{
  const bytes=new TextEncoder().encode(EXAMPLE_TEX).buffer;
  assert.equal(await fileId(bytes,null),await fileId(bytes));
});
test('local recording time axis works without initializing a MIDI player',()=>{
  const settings=new alphaTab.Settings();
  const score=alphaTab.importer.ScoreLoader.loadAlphaTex(EXAMPLE_TEX,settings);
  const lookup=recordingTimeline(score,settings);
  assert.equal(lookup.masterBars.length,8);
  const played=playbackTargetsFor(score,0,lookup);
  assert.equal(played[1].time,.75);
  assert.ok(played.length>10);
});
