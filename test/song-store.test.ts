import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songKey, unusedFiles, type Song, type Backing } from '../player/src/library/song-store.ts';

const recording: Backing = {kind:'local',id:'audio',name:'test.mp3'};
const video: Backing = {kind:'youtube',id:'audio'};
function song(scoreId:string, backing?:Backing): Song {
  return {key:songKey(scoreId,backing),scoreId,backing,name:'score.gp',title:'Test',track:0,trackName:'Gitarre',updated:0};
}

test('library keys distinguish files and YouTube, but not renamed copies',()=>{
  assert.equal(songKey('gp',recording),songKey('gp',{...recording,name:'renamed.mp3'}));
  assert.equal(new Set([songKey('gp'),songKey('gp',video),songKey('gp',recording),songKey('gp2',recording)]).size,4);
});

test('removing a song keeps files shared by another arrangement or backing',()=>{
  const entry=song('gp',recording);
  assert.deepEqual(unusedFiles(entry,[song('gp',video),song('gp2',recording)]),[]);
  assert.deepEqual(unusedFiles(entry,[song('gp',video)]),['audio']);
  assert.deepEqual(unusedFiles(entry,[song('gp2',recording)]),['gp']);
  assert.deepEqual(unusedFiles(entry,[]),['gp','audio']);
  assert.deepEqual(unusedFiles(song('gp',video),[]),['gp']);
});
