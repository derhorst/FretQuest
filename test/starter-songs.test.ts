import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as at from '@coderline/alphatab';
import {grades} from '../player/src/course/lesson-map.ts';
import {rankingKey} from '../player/src/playback/ranking.ts';
import {listTracks,playbackTargetsFor,targetsFor} from '../player/src/notation/score.ts';
import {chordChanges,sheets} from '../player/src/library/starter-parts.ts';
import {starterScore} from '../player/src/library/starter-score.ts';
import {starters,parts,starterFromQuery,starterLink,starterKey,encore} from '../player/src/library/starter-songs.ts';

test('starter catalog and each optional course finale open a known part',()=>{
  assert.equal(starters.length,9);
  assert.equal(starters.filter(s=>s.edition).length,6);
  assert.deepEqual(starters.map(s=>s.id).sort(),Object.keys(sheets).sort());
  const keys=new Set<string>();
  for(const song of starters)for(const part of parts){
    const params=new URL(starterLink(song,part),'https://example.org/Fretted/player/').searchParams;
    assert.deepEqual(starterFromQuery(params),{song,part});
    keys.add(starterKey(song,part));
  }
  assert.equal(keys.size,27);
  grades.forEach((_,i)=>{
    const {song,part}=encore(i+1);
    assert.ok(keys.has(starterKey(song,part)));
  });
  assert.equal(starterFromQuery(new URLSearchParams('starter=unknown')),undefined);
  assert.equal(starterFromQuery(new URLSearchParams('starter=grace&part=bass'))?.part,'chords');
});

test('offline links ignore the collection fragment and arrangement parameters when locating page assets',async()=>{
  const scope='https://example.org/Fretted/player/';
  type FetchEvent={request:{url:string;method:string};respondWith:(url:Promise<string>)=>void};
  let handle!:(event:FetchEvent)=>void;
  runInNewContext(readFileSync('player/sw.js','utf8'),{
    URL,importScripts(){},
    self:{
      registration:{scope},location:{href:scope+'sw.js'},
      manifest:{version:'test',files:['./songs.html','./practice.html']},
      addEventListener(name:string,callback:typeof handle){if(name==='fetch')handle=callback;}
    },
    caches:{open:async()=>({match:(url:string)=>url})}
  });
  async function cached(path:string){
    let result:Promise<string>|undefined;
    handle({request:{url:scope+path,method:'GET'},respondWith:url=>result=url});
    return result;
  }
  assert.equal(await cached('songs.html#starters'),scope+'songs.html');
  assert.equal(await cached(starterLink(starters[0],'advanced')),scope+'practice.html');
  assert.equal(await cached('recording.mp3#starters'),undefined);
});

for(const song of starters)test(song.title+' plays three separate guitar parts in time with the band',()=>{
  const changes=chordChanges(song.id);
  const keys=new Set<string>();
  const barTicks=song.meter[0]*3840/song.meter[1];
  for(const part of parts){
    const settings=new at.Settings();
    const score=starterScore({song,part},settings);
    assert.equal(score.title,song.title);
    assert.equal(score.tempo,song.tempo);
    assert.equal(score.masterBars.length,changes.length);
    assert.ok(changes.length>=12);
    assert.deepEqual(listTracks(score).map(t=>t.strings),[6,6,4,0]);
    assert.deepEqual([score.masterBars[0].timeSignatureNumerator,score.masterBars[0].timeSignatureDenominator],song.meter);
    for(const track of score.tracks){
      const staff=track.staves[0];
      assert.equal(staff.bars.length,changes.length);
      for(const bar of staff.bars){
        const beats=bar.voices[0].beats;
        assert.equal(beats.reduce((n,b)=>n+b.playbackDuration,0),barTicks,part+' / '+track.name+' / bar '+bar.index);
        if(!staff.isPercussion)for(const beat of beats)for(const n of beat.notes){
          assert.ok(n.string>=1&&n.string<=staff.tuning.length);
          assert.ok(n.fret>=0&&n.fret<=12);
        }
      }
    }
    const file=new at.midi.MidiFile();
    const generator=new at.midi.MidiFileGenerator(score,settings,new at.midi.AlphaSynthMidiFileHandler(file));
    generator.generate();
    const attacks=file.events.filter(e=>e instanceof at.midi.NoteOnEvent);
    assert.deepEqual(new Set(attacks.map(e=>e.track)),new Set([0,1,2,3]));
    assert.equal(new Set(attacks.map(e=>e.channel)).size,4);
    const played=playbackTargetsFor(score,0,generator.tickLookup);
    const written=targetsFor(score,0);
    assert.ok(played.length>=changes.length);
    assert.deepEqual(played.map(t=>t.tick),written.map(t=>t.tick));
    assert.deepEqual([...new Set(attacks.filter(e=>e.track===0).map(e=>e.tick))],played.map(t=>t.tick));
    played.forEach(t=>assert.ok(Math.abs(t.time!-t.tick*60/(960*song.tempo))<0.015));
    if(part==='chords'){
      assert.deepEqual(played.map(t=>t.chord),changes.flat());
      assert.ok(played.every(t=>t.notes.length>=3&&t.strum==='symbol'));
    }else{
      assert.ok(played.every(t=>!t.strum));
      if(part==='melody')assert.ok(played.every(t=>t.notes.length===1&&!t.chord));
      else assert.ok(played.length>changes.flat().length);
    }
    keys.add(rankingKey(song.title,0,1,false,played));
  }
  assert.equal(keys.size,3);
});
