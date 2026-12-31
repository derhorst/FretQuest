import {test} from 'node:test';
import assert from 'node:assert/strict';
import {get} from 'svelte/store';
import {inspectSong,prepareSong} from '../player/src/library/song-form.ts';
import {previewGuide} from '../player/src/sync/assistant.ts';
import {scoreTemplate} from '../player/src/sync/guide.ts';
import {TimeMap} from '../player/src/sync/sync.ts';
import {RepeatPanel,repeatSetup,repeatPreview} from '../player/src/sync/repeat-panel.ts';
import {repeatChoice} from '../player/src/sync/repeat.ts';

const bars=[0,2,4,6,8].map((time,i)=>({time,label:'Bar '+(i+1)}));

test('pasted score inspection and preparation keep the submitted title and reject conflicting audio',async()=>{
  const file=new File(['C G Am F'],'Tablature.txt');
  const {parsed,message}=await inspectSong(file,undefined,true);
  assert.ok(parsed);
  assert.match(message,/^4 /);
  const info={title:'Practice',artist:'Test'};
  const {entry}=await prepareSong(info,undefined,parsed,undefined,'');
  assert.equal(entry.title,info.title);
  assert.equal(entry.artist,info.artist);
  assert.equal(entry.track,0);
  await assert.rejects(prepareSong(info,undefined,parsed,new File([],'take.mp3'),'https://youtu.be/abcdefghijk'));
});

test('manual repeat preview validates ranges and restores saved sections without editing the original map',()=>{
  const map=new TimeMap(bars,8);
  const noop=()=>{};
  const panel=new RepeatPanel(noop,noop,noop,noop);
  panel.update(map,[]);
  const setup=get(repeatSetup);
  assert.equal(repeatPreview(setup,{first:0,end:2,missing:2}).plan,undefined);
  const range={first:0,end:4,missing:1};
  const {plan}=repeatPreview(setup,range);
  assert.ok(plan);
  assert.ok(plan.map.duration>map.duration);
  panel.restore(repeatChoice(plan));
  assert.deepEqual(get(repeatSetup).restored,range);
  panel.restore('original');
  assert.equal(get(repeatSetup).keep,true);
  assert.deepEqual(map.anchors,[]);
});

test('video preview leaves the applied map intact and disables seeking outside the recording',()=>{
  const map=new TimeMap(bars,7);
  const draft=[{bar:0,seconds:1}];
  const preview=previewGuide(map,scoreTemplate(bars),draft,4);
  assert.equal(preview.time,undefined);
  assert.equal(preview.anchors?.[0].seconds,1);
  assert.equal(previewGuide(map,scoreTemplate(bars),draft,2).time,5);
  assert.deepEqual(map.anchors,[]);
});
