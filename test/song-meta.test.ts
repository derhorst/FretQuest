import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggest,songInfo,displaySong} from '../player/src/library/song-meta.ts';

test('fields prefer GP then recording tags then filename',()=>{
  assert.deepEqual(suggest({title:' Song '},{title:'Audio',artist:'Band'},'a.gp','b.mp3'),{title:'Song',artist:'Band'});
  assert.deepEqual(suggest({}, {},'a.gp','Band - Song.flac'),{title:'Song',artist:'Band'});
});
test('legacy entries and edited titles with dashes',()=>{
  assert.deepEqual(songInfo({title:'Song – Band'}),{title:'Song',artist:'Band'});
  const info={title:'Song – Live',artist:''};
  assert.deepEqual(songInfo(info),info);
  assert.equal(displaySong(info),info.title);
});
