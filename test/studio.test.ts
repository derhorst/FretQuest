import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chordFrets,textScore} from '../src/notation/text-score.ts';
import {importSong} from '../src/notation/import-score.ts';
import {targetsFor,listTracks} from '../src/notation/score.ts';
import {create,editable,arrangementFile,decodeArrangement,renderArrangement,move,put,
  simplify,transpose,removePart,emptyFrets,validateArrangement,meters,units} from '../src/studio/arrangement.ts';
import {inspectSong,selectTrack} from '../src/library/song-form.ts';
import {fileId} from '../src/library/file-id.ts';
import {pairFiles,summarize} from '../src/studio/imports.ts';
import {pack,unpack,verify} from '../src/studio/project.ts';
import {cleanSettings,identity,syncKey,timingRecords,restorePractice,settingsFor,type Settings} from '../src/studio/transfer.ts';
import {community,submission} from '../src/sync/community.ts';
import {bestMatches,type Candidate} from '../src/sync/matching.ts';

const note=(at:number,chord:string)=>({at,chord,frets:chordFrets(chord)});
test('batch assignment is deterministic, leaves collisions unassigned and works across extensions',()=>{
  const files=(...names:string[])=>names.map(name=>new File([],name));
  const scores=files('Etude-Tabs.gp','Second.txt','Study.gp');
  const recordings=files('SECOND.ogg','Etude (official audio).flac','Study.mp3','Study.ogg');
  assert.deepEqual(pairFiles(scores,recordings),[recordings[1],recordings[0],undefined]);
  assert.deepEqual(pairFiles(files('Study.gp','Study.txt'),files('study.flac')),[undefined,undefined]);
  assert.equal(pairFiles(scores.slice(0,1),[recordings[1]])[0],recordings[1]);
});
test('track selection and preview use the chosen staff and preserve the score ID',async()=>{
  const input=new File([new Uint8Array(await readFile('test/fixtures/capo.gp'))],'fixture.gp');
  const {score,parsed}=await inspectSong(input,undefined,false);
  const choices=listTracks(score!).filter(t=>t.playable);
  assert.ok(choices.length>=2);
  for(const {index} of choices){
    const data=selectTrack(input,parsed!.scoreId,score!,index);
    assert.equal(data.track,index);
    assert.equal(data.details.capo,score!.tracks[index].staves[0].capo);
    assert.equal(summarize(score!,index).bars,score!.masterBars.length);
  }
  assert.throws(()=>selectTrack(input,parsed!.scoreId,score!,300));
});
test('authored chords, linked sections, rests and tabs round trip through the real player importer',async()=>{
  const a=create();a.title='Study';a.tempo=120;
  a.parts[0].bars=[[note(0,'C'),note(20,'Am')],[{at:4,frets:[-1,-1,-1,-1,-1,2]}]];
  a.order.push(0);
  put(a.parts[0].bars[0],note(20,'D'));
  const file=arrangementFile(a);
  const bytes=new Uint8Array(await file.arrayBuffer());
  assert.deepEqual(decodeArrangement(bytes),a);
  const score=await importSong(bytes,undefined,file.name);
  const played=targetsFor(score,0);
  assert.deepEqual(played.map(t=>t.tick),[0,2400,4320,7680,10080,12000]);
  assert.deepEqual(played.map(t=>t.chord),['C','D',undefined,'C','D',undefined]);
  assert.equal(played[2].notes[0],66);
  assert.equal(score.masterBars[2].section?.text,a.parts[0].name);
  removePart(a,0);
  assert.equal(a.parts.length,1);
  a.parts.push({name:'Other',bars:[[note(0,'G')]]});a.order.push(1);
  move(a.order,1,0);removePart(a,1);
  assert.deepEqual(a.order,[0]);assert.equal(a.parts[0].name,'Other');
});
test('editor handles all supported meters, rests and arbitrary beat boundaries',()=>{
  for(const meter of meters){
    const a=create();a.meter=meter;
    a.parts[0].bars=[[note(0,'Em'),{at:5,frets:emptyFrets()},note(11,'D')],[note(0,'Em')]];
    const score=renderArrangement(a);
    assert.deepEqual(targetsFor(score,0).map(t=>t.tick),[0,1320,units(meter)*120]);
    assert.deepEqual(targetsFor(score,0).map(t=>t.chord),['Em','D','Em']);
  }
});
test('copy and transpose preserve the original and reject invalid notes, order and oversized repeats',()=>{
  const a=editable(textScore('[Intro]\n| Em A | D |'),0);
  const copy=transpose(a,2);
  assert.equal(copy.parts[0].bars[0][0].chord,'F#m');
  assert.equal(a.parts[0].bars[0][0].chord,'Em');
  assert.throws(()=>validateArrangement({...a,order:[4]}));
  assert.throws(()=>validateArrangement({...a,order:Array(1001).fill(0)}));
  assert.throws(()=>validateArrangement({...a,meter:'9/1'}));
  a.parts[0].bars[0][0].frets[0]=99;
  assert.throws(()=>renderArrangement(a));
});

const scoreFile=new File(['| D | Em |'],'private-title.cho');
const audio=new File(['test audio'],'private-name.wav');
const song={key:'local',title:'Study',artist:'Test',name:scoreFile.name,updated:1,
  scoreId:await fileId(await scoreFile.arrayBuffer()),track:0,trackName:'Guitar',
  backing:{kind:'local' as const,id:await fileId(await audio.arrayBuffer()),name:audio.name}};
const settings:Settings={timing:{anchors:[{bar:0,seconds:0,scoreOrigin:.1},{bar:2,seconds:5,confidence:.9}],meter:'4/4',repeat:'original'},
  practice:{order:[1,2],layout:[{start:0,name:'Intro'}],lead:true}};
test('project uses anonymous attachment names and strips private fields, even with embedded files',async()=>{
  for(const withScore of [true,false])for(const withAudio of [true,false]){
    const file=pack(song,scoreFile,audio,{...settings,report:'secret'} as Settings,{score:withScore,audio:withAudio});
    assert.doesNotMatch(await file.text(),/secret|private-title|private-name/);
    const data=await unpack(file);
    assert.deepEqual(data.manifest.source,identity(song));
    assert.deepEqual(JSON.parse(JSON.stringify(data.manifest.settings)),settings);
    assert.equal(!!data.score,withScore);assert.equal(!!data.audio,withAudio);
    if(data.audio)await verify(data.audio,song.backing.id);
    if(data.score)await verify(data.score,song.scoreId);
    await assert.rejects(unpack(file.slice(0,file.size-1)));
  }
  const link={...song,backing:{kind:'youtube' as const,id:'abcdefghijk'}};
  const {manifest}=await unpack(pack(link,scoreFile,undefined,settings,{score:true,audio:false}));
  assert.equal(syncKey(manifest.source),'guitar-detect.sync.v1.'+song.scoreId+'.youtube.abcdefghijk');
  await assert.rejects(verify(audio,song.scoreId));
  await assert.rejects(unpack(new Blob(['invalid header'])));
  assert.throws(()=>cleanSettings({timing:{anchors:[{bar:1,seconds:2},{bar:2,seconds:1}]}}));
  assert.throws(()=>cleanSettings({practice:{order:[1],layout:[{start:5,name:'Bad'}],lead:true}}));
});
test('community lookups are opt-in, exact only and never overwrite local markers',async()=>{
  const profile:Candidate={version:1,id:'local',...identity(song),duration:5,
    anchors:settings.timing!.anchors,title:'private',structure:new Uint16Array(4),sound:new Int8Array(50)};
  let enabled=false;
  const calls:string[]=[];
  const provider=community(async(op,payload)=>{
    calls.push(JSON.stringify(payload));
    if(op==='submit')return 'accepted';
    const row={...submission(profile),id:'remote',up:40,down:0};
    return [row,{...row,scoreId:'different'},{...row,anchors:[]},{...row,up:-1}];
  },()=>enabled);
  assert.deepEqual(await provider.find(profile),[]);
  await assert.rejects(provider.submit(profile));assert.equal(calls.length,0);
  enabled=true;
  const matches=await bestMatches(profile,[0,2.5,5].map(time=>({time,label:''})),[provider]);
  assert.equal(matches.length,1);assert.equal(matches[0].automatic,false);
  assert.equal(await provider.submit(profile),'accepted');
  await provider.vote('remote',1);
  assert.doesNotMatch(calls.join(''),/private|sound|structure|title|local/);
});
test('simplification keeps minor quality, tab notes and linked copies',()=>{
  const a=create();
  a.order.push(0);
  a.parts[0].bars=[[note(0,'Cmaj7'),note(4,'C'),note(12,'Am7'),{at:16,frets:[-1,-1,-1,-1,-1,0]}]];
  simplify(a);
  assert.deepEqual(a.parts[0].bars[0].map(h=>h.chord),['C','Am',undefined]);
  assert.equal(targetsFor(renderArrangement(a),0).length,6);
});
test('local pinned markers and personal results survive imports, only layout and choices transfer',()=>{
  const storage=new Map<string,string>();
  const local={
    getItem:(key:string)=>storage.get(key)??null,
    setItem:(key:string,value:string)=>{storage.set(key,value);Object.assign(local,{[key]:value});}
  };
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local});
  try{
    const key=syncKey(identity(song));
    for(const [k,v] of timingRecords(song,settings.timing))local.setItem(k,v);
    assert.deepEqual(JSON.parse(local.getItem(key)!),settings.timing!.anchors);
    assert.equal(timingRecords(song,{anchors:[]}).size,0);
    const progress='fq.parts.'+key+'.0.1,2';
    local.setItem(progress,JSON.stringify({report:'private',progress:{best:{intro:90}}}));
    assert.ok(restorePractice(song,settings));
    assert.equal(JSON.parse(local.getItem(progress)!).report,'private');
    assert.deepEqual(JSON.parse(JSON.stringify(settingsFor(song))),settings);
    assert.ok(restorePractice(song,{practice:{order:[1,2],layout:[{start:0,name:'Replacement'}],lead:false}}));
    assert.equal(settingsFor(song).practice?.layout?.[0].name,'Intro');
  }finally{Reflect.deleteProperty(globalThis,'localStorage');}
});
test('truncated, altered and wrong-version projects are rejected before use',async()=>{
  const data=pack(song,scoreFile,audio,settings,{score:true,audio:true});
  await assert.rejects(unpack(new Blob([data.slice(0,-1),'!'])),/match/);
  const bytes=new Uint8Array(await data.arrayBuffer());
  const start=new TextDecoder().decode(bytes).indexOf('"version":1');
  bytes[start+10]=50;
  await assert.rejects(unpack(new Blob([bytes])),/unsupported/);
});

test('projects preserve a manual capo independently of automatically detected pitch',async()=>{
  for(const capoOverride of [0,2,7]){
    const file=pack({...song,capoOverride},scoreFile,audio,{...settings,capoOverride},{score:true,audio:true});
    const {manifest}=await unpack(file);
    assert.equal(manifest.settings.capoOverride,capoOverride);
    assert.equal(manifest.settings.timing?.transpose,undefined);
  }
  for(const capoOverride of [-1,1.5,25])assert.throws(()=>cleanSettings({capoOverride}));
});
