import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songKey, unusedFiles, type Song, type Backing } from '../src/library/song-store.ts';

import {findSong,findSource,linkedCopies,savedOriginal,sources,videoSource,withSource} from '../src/library/song-sources.ts';
import {identity,syncKey} from '../src/studio/transfer.ts';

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

test('adding a video keeps the song, local recording and track with independent timing',()=>{
  const original={...song('score',recording),track:2,artist:'Artist',workId:'work',parentScoreId:'parent'};
  const youtube=videoSource('abcde-123_4');
  const linked=withSource(original,youtube);
  assert.equal(linked.key,original.key);
  assert.deepEqual(sources(linked),[youtube,recording]);
  assert.equal(linked.track,2);
  assert.equal(linked.artist,original.artist);
  assert.equal(linked.parentScoreId,original.parentScoreId);
  assert.equal(linked.workId,original.workId);
  assert.notEqual(syncKey(identity(linked)),syncKey(identity(original)));
  assert.deepEqual(unusedFiles(original,[linked]),[]);
  assert.deepEqual(unusedFiles(linked,[]),['score','audio']);
  assert.deepEqual(findSource([linked],original.key)?.backing,recording);
  assert.deepEqual(findSong([linked],original.key)?.backing,youtube);
  assert.throws(()=>videoSource('bad'));
});

test('a solo score retains its MIDI option and repeated links only switch the active source',()=>{
  const original=song('score');
  const first=videoSource('abcde-123_4'),second=videoSource('xyzab-123_4');
  const linked=withSource(withSource(original,first),second);
  assert.deepEqual(sources(linked),[second,first,undefined]);
  assert.deepEqual(withSource(linked,second),linked);
  const reopened=withSource(linked,first);
  assert.deepEqual(sources(reopened),[first,second,undefined]);
  const solo=withSource(reopened,undefined);
  assert.deepEqual(sources(solo),[undefined,first,second]);
  assert.equal(solo.key,original.key);
  const videoOnly=withSource(song('other',first),second);
  assert.deepEqual(sources(videoOnly),[second,first]);
});

test('legacy duplicates merge into the original and old video URLs still select their recording',()=>{
  const original=song('score',recording);
  const a=song('score',videoSource('abcde-123_4'));
  const b=song('score',videoSource('xyzab-123_4'));
  const [{song:merged,copies}]=linkedCopies([a,original,b]);
  assert.deepEqual(copies,[a,b]);
  assert.equal(merged.key,original.key);
  assert.equal(merged.backing,recording);
  assert.equal(sources(merged).length,3);
  assert.equal(findSong([merged],a.key)?.backing,a.backing);
  assert.equal(findSong([merged],b.key)?.key,original.key);
  assert.deepEqual(linkedCopies([original,{...a,track:1},{...b,title:'Alternate'}]),[]);
  assert.deepEqual(linkedCopies([original,a,song('score',{...recording,id:'second'})]),[]);
});

test('importing a new video links only to an unambiguous original of the same score',()=>{
  const original=song('score',recording);
  const other=song('score',{...recording,id:'second'});
  const incoming=song('score',videoSource('abcde-123_4'));
  assert.equal(savedOriginal([original],incoming),original);
  assert.equal(savedOriginal([original,other],incoming),undefined);
  assert.equal(savedOriginal([original,other],other),other);
  assert.equal(savedOriginal([original],{...incoming,track:1}),undefined);
  assert.equal(savedOriginal([original],other),undefined);
});
