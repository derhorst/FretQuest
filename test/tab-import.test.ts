import test from 'node:test';
import assert from 'node:assert/strict';
import {fileId} from '../src/library/file-id.ts';
import {exactSource} from '../src/studio/community-import.ts';
import {importInfo,pastedTab,selectedVideo,tabInfo} from '../src/studio/tab-import.ts';
import type {CatalogSong} from '../src/sync/community-catalog.ts';

const url='https://tabs.ultimate-guitar.com/tab/studio-test/early-train-chords-1234567';
const original='abcdefghijk',alternate='1234-abcd_2';
const source:CatalogSong={scoreId:'a'.repeat(64),recordingId:'b'.repeat(64),id:'one',
  duration:12,tabUrl:url,videoIds:[alternate],standing:'new',up:0,down:0};
const inferred={title:'Early Train',artist:'Studio Test'};
const fallback={title:'Tablature',artist:''};

test('older tab links supply editable names only for recognizable Ultimate Guitar paths',()=>{
  assert.deepEqual(tabInfo(url+'?utm_source=tab#top'),inferred);
  assert.deepEqual(tabInfo(url.replace('chords','tab-ver-2')),inferred);
  assert.deepEqual(tabInfo(url.replace('chords','guitar-pro')),inferred);
  assert.deepEqual(tabInfo(url.replace('early-train','sp%C3%A4ter-zug')),{...inferred,title:'Später Zug'});
  for(const unsafe of [undefined,url.replace('com/','com.example/'),url+'?token=private',
      url.replace('https','http'),url.replace('early','%E0%A4'),url.replace('chords','random')])
    assert.equal(tabInfo(unsafe),undefined);
});

test('public fields, embedded names, inferred names and filename fallback are used per field',()=>{
  assert.deepEqual(importInfo(source,{},fallback),inferred);
  assert.deepEqual(importInfo(source,{artist:'Studio TEST'},fallback),{...inferred,artist:'Studio TEST'});
  const listing={title:'Train at Dawn',artist:''};
  assert.deepEqual(importInfo({...source,listing},{title:'Draft'},fallback),{...listing,artist:inferred.artist});
  assert.deepEqual(importInfo({...source,tabUrl:null},{},fallback),fallback);
  assert.deepEqual(importInfo({scoreId:source.scoreId,tabUrl:url,up:0,down:0,standing:'new'}, {},fallback),inferred);
});

test('a linked video can be preselected without inheriting markers for another recording',()=>{
  assert.equal(selectedVideo(source),alternate);
  assert.equal(exactSource(source,source.scoreId,undefined,'https://youtu.be/'+alternate),false);
  const youtube={...source,recordingId:'youtube.'+original};
  assert.equal(selectedVideo(youtube),original);
  assert.equal(selectedVideo(youtube,'https://youtu.be/'+alternate+'?t=22'),alternate);
  assert.equal(selectedVideo(youtube,alternate),alternate);
  assert.equal(selectedVideo(youtube,'',true),alternate);
  assert.equal(selectedVideo(youtube,'https://youtu.be/otherTEST99'),original);
  assert.equal(selectedVideo({...source,videoIds:[]}),undefined);
});

test('clipboard line endings recover the exact score file without changing other tabs',async()=>{
  const text='| Em | Am |\n| C | D |';
  const windows=text.replaceAll('\n','\r\n')+'\r\n';
  const hash=(value:string)=>fileId(new TextEncoder().encode(value).buffer);
  const id=await hash(windows);
  const matched=await pastedTab(text,id);
  assert.equal(await matched.text(),windows);
  assert.equal(await fileId(await matched.arrayBuffer()),id);
  assert.equal(await (await pastedTab(text+'\n',await hash(text))).text(),text);
  for(const changed of [' '+text,text.replace('Am','G'),text+'\n[End]']){
    const file=await pastedTab(changed,id);
    assert.equal(await file.text(),changed);
    assert.notEqual(await fileId(await file.arrayBuffer()),id);
  }
  assert.equal(await (await pastedTab(text)).text(),text);
});
