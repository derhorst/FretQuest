import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPaste,pastedTab} from '../src/studio/tab-import.ts';
import {fingerprint} from '../src/notation/score-identity.ts';
import {inspectSong} from '../src/library/song-form.ts';
import {scoreMatch,type CatalogSong} from '../src/sync/community-catalog.ts';
import {validUpload,type Permission} from '../src/sync/cloud-wire.ts';
import {syncDirection} from '../src/library/cloud-state.ts';
import {localLibrary,setLibraryProvider,songKey,type Song} from '../src/library/song-store.ts';
import {makeProject,synchronize,install} from '../src/library/cloud-projects.ts';
import {pack,unpack} from '../src/studio/project.ts';
import {fileId} from '../src/library/file-id.ts';
import type {Cloud} from '../src/library/cloud-client.ts';

const study='| Dm | G | Am | C |\n| Em | D | A | G |';
async function parse(text:string){
  const {score,parsed}=await inspectSong(await pastedTab(text),undefined,true);
  return fingerprint(score!,parsed!.track);
}
test('content matching ignores formatting, distinguishes changed pitches from rhythm and rejects a different bar grid',async()=>{
  const text='Autoscroll\n'+study.replaceAll(' ','\u00a0')+'\u200b\nPrint tab';
  assert.equal(cleanPaste(text),study);
  assert.equal(cleanPaste('   D    G\n'), '   D    G\n');
  const print=await parse(study);
  const item={print,scoreId:'a'.repeat(64)} as CatalogSong;
  assert.equal(scoreMatch(item,item.scoreId),'exact');
  assert.equal(scoreMatch(item,'other',await parse('\n'+study+'\n')),'musical');
  assert.equal(scoreMatch(item,'other',await parse(study.replace('Dm','Am'))),'grid');
  assert.equal(scoreMatch(item,'other',await parse(study+'\n| A | D |')),'different');
  assert.equal(scoreMatch({...item,print:undefined},'other',print),'different');
});
test('private sync only uploads previously linked changes and flags ambiguous copies',()=>{
  assert.equal(syncDirection('a'),'download');
  assert.equal(syncDirection('a','a'),'same');
  assert.equal(syncDirection('a','b','b'),'download');
  assert.equal(syncDirection('a','b','a'),'upload');
  assert.equal(syncDirection('a','b'),'conflict');
  assert.equal(syncDirection('a','b','c'),'conflict');
});
test('a license selection and explicit confirmation are mandatory for public scores',()=>{
  const permission:Permission={label:'Lead',credit:'Author',url:'',license:'CC-BY-4.0',confirmed:true};
  const valid=(partial:Partial<Permission>)=>validUpload({access:'public',permission:{...permission,...partial}});
  assert.equal(valid({}),true);
  assert.equal(valid({credit:' '}),false);
  assert.equal(valid({confirmed:false}),false);
  assert.equal(valid({license:'Public domain'}),false);
  assert.equal(valid({license:'Public domain',url:'https://example.org/study'}),true);
  assert.equal(valid({url:'https://example.org/?token=private'}),false);
  assert.equal(valid({revisionOf:'one',alternativeTo:'two'}),false);
});
test('public exports drop the active local recording even when audio is enabled for private backup',async t=>{
  const file=await pastedTab(study),audio=new File(['test audio'],'private.ogg');
  const scoreId=await fileId(await file.arrayBuffer());
  const backing={kind:'local' as const,id:await fileId(await audio.arrayBuffer()),name:audio.name};
  const song:Song={scoreId,key:songKey(scoreId,backing),backing,title:'Test',artist:'Author',track:0,trackName:'Chords',updated:1,name:file.name};
  const data=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)}});
  let saved:Song|undefined;
  setLibraryProvider({...localLibrary,readSong:async s=>s.backing?[file,audio]:[file],saveSong:async s=>{saved=s;}});
  t.after(()=>{setLibraryProvider(localLibrary);Reflect.deleteProperty(globalThis,'localStorage');});
  const pub=await unpack(await makeProject(song,true,true));
  assert.equal(pub.audio,undefined);
  assert.equal(pub.manifest.source.recordingId,'');
  const backup=await unpack(await makeProject(song,false,true));
  assert.equal(backup.manifest.source.recordingId,backing.id);
  assert.equal(await backup.audio!.text(),'test audio');
  const video={kind:'youtube' as const,id:'abcdefghijk'};
  const source={...song,backing:video,key:songKey(scoreId,video)};
  const blob=pack(source,file,undefined,{timing:{anchors:[{bar:0,seconds:0},{bar:1,seconds:2}]}},{score:true,audio:false});
  const project={id:'copy',digest:await fileId(await blob.arrayBuffer()),bytes:blob.size,score:scoreId,
    recording:'youtube.'+video.id,track:0,markers:2,title:song.title,artist:'Author',updated:1,revision:1,public:0,up:0,down:0,vote:0,mine:1};
  const api={signal:new AbortController().signal,download:async()=>blob} as unknown as Cloud;
  const sync=await synchronize(api,[project,{...project,public:1}],[],()=>{});
  assert.deepEqual(sync,{uploaded:0,downloaded:1,conflicts:[]});
  assert.equal(saved?.details?.tuning,'Standard');
  assert.deepEqual(saved?.backing,video);
  await assert.rejects(install(api,{...project,score:'b'.repeat(64)},[]));
});
