import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggest,songInfo,displaySong} from '../src/library/song-meta.ts';
import {get} from 'svelte/store';
import {SongLibrary} from '../src/library/song-library.ts';
import {scoreDetails,scoreName} from '../src/playback/practice-state.ts';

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

test('the score heading uses saved metadata while results keep the combined song name',()=>{
  const library=new SongLibrary();
  const entry={key:'key',scoreId:'score',name:'score.gp',track:0,trackName:'Guitar',updated:0,
    backing:{kind:'local' as const,id:'sound',name:'another-name.mp3'}};
  library.select({...entry,title:'Song – Live',artist:'Band'});
  assert.deepEqual(get(scoreDetails),{title:'Song – Live',artist:'Band'});
  assert.equal(get(scoreName),'Song – Live – Band');
  library.select({...entry,title:'Old song – Artist'});
  assert.deepEqual(get(scoreDetails),{title:'Old song',artist:'Artist'});
  assert.equal(get(scoreName),'Old song – Artist');
});
