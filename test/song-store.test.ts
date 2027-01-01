import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songKey, unusedFiles, videoVersion, type Song, type Backing } from '../src/library/song-store.ts';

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

test('a later YouTube link reuses the saved score and track with independent timing',()=>{
  const source={...song('score',recording),track:2,artist:'Artist',workId:'work',parentScoreId:'parent'};
  const copy=videoVersion(source,'abcde-123_4');
  assert.equal(copy.key,'score.youtube.abcde-123_4');
  assert.deepEqual(copy.backing,{kind:'youtube',id:'abcde-123_4'});
  assert.equal(copy.track,2);
  assert.equal(copy.artist,source.artist);
  assert.equal(copy.parentScoreId,source.parentScoreId);
  assert.equal(copy.workId,source.workId);
  assert.equal(source.backing,recording);
  assert.deepEqual(unusedFiles(copy,[source]),[]);
  assert.equal(videoVersion(copy,'abcde-123_4').key,copy.key);
  assert.equal(videoVersion(song('score'),'abcde-123_4').key,copy.key);
  assert.throws(()=>videoVersion(source,'bad'));
});
