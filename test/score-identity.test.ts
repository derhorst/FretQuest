import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPaste,pastedTab} from '../src/studio/tab-import.ts';
import {fingerprint} from '../src/notation/score-identity.ts';
import {inspectSong} from '../src/library/song-form.ts';
import {scoreMatch,type CatalogSong} from '../src/sync/community-catalog.ts';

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
