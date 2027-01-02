import test from 'node:test';
import assert from 'node:assert/strict';
import {d1Source,fetchScore,shareScore,type ScoreSource} from '../src/library/score-sources.ts';
import {fileId} from '../src/library/file-id.ts';
import {catalogPage} from '../src/sync/community-catalog.ts';
import {maxScoreBytes,encodeScore,decodeScore,type SharedScore} from '../src/sync/score-wire.ts';
import {CommunityError} from '../src/sync/community-client.ts';
import {savedScore} from '../src/library/song-sources.ts';

const raw=new TextEncoder().encode('Test entry');
const score:SharedScore={id:'file-id',scoreId:await fileId(raw.buffer),title:'Title',artist:'Artist',credit:'Author',
  license:'CC0-1.0',track:0,bytes:raw.byteLength,ext:'.txt',url:''};
const signal=new AbortController().signal;
test('public file transfer requests only a content reference, and never an account token',async()=>{
  const source=d1Source('https://example.org',async(url,init)=>{
    assert.equal(url,'https://example.org/v1/score-get');
    assert.equal(new Headers(init?.headers).get('Authorization'),null);
    assert.deepEqual(JSON.parse(String(init?.body)),{version:1,id:score.id,scoreId:score.scoreId});
    return Response.json(encodeScore(raw));
  });
  const result=await fetchScore(score,[source],signal);
  assert.equal(result.name,'score.txt');
  assert.equal(await result.text(),'Test entry');
  await assert.rejects(shareScore('','',signal,result,score.scoreId,score,false),/permission/);
});
test('future peer adapters use the same verified bytes, with fallback on missing or corrupt data only',async()=>{
  const peer:ScoreSource={async read(ref){
    assert.deepEqual(Object.keys(ref).sort(),['bytes','id','scoreId']);
    return raw;
  }};
  const wrong:ScoreSource={async read(){return new Uint8Array(raw.length);}};
  await assert.rejects(fetchScore(score,[wrong],signal),/hash mismatch/);
  const tiny:ScoreSource={async read(){return new Uint8Array(1);}};
  await assert.rejects(fetchScore(score,[tiny],signal),/size/);
  assert.equal((await fetchScore(score,[tiny,wrong,peer],signal)).size,raw.length);
  const revoked:ScoreSource={async read(){throw new CommunityError(404);}};
  await assert.rejects(fetchScore(score,[revoked,peer],signal),CommunityError);
  const abort=new AbortController();
  const stopped:ScoreSource={async read(){abort.abort();return raw;}};
  await assert.rejects(fetchScore(score,[stopped,peer],abort.signal),{name:'AbortError'});
});
test('invalid file metadata cannot redirect an existing catalog item to another score',()=>{
  const item={id:'markers',scoreId:score.scoreId,recordingId:'youtube.abcdefghijk',duration:30,
    up:1,down:0,standing:'rated' as const,shared:score};
  assert.equal(catalogPage({items:[item],more:false}).items[0].shared?.id,score.id);
  for(const patch of [{ext:'.mp3'},{bytes:0},{bytes:maxScoreBytes+1},{track:1.75},{url:'javascript:bad'},{videoId:'invalid'}]){
    const shared={...score,...patch};
    assert.throws(()=>catalogPage({items:[],more:false,scores:[shared]}));
    assert.equal(catalogPage({items:[{...item,shared}],more:false}).items[0].shared,undefined);
  }
  assert.equal(catalogPage({items:[{...item,scoreId:'b'.repeat(64)}],more:false}).items[0].shared,undefined);
  assert.deepEqual(decodeScore(encodeScore(raw)),raw);
  assert.throws(()=>encodeScore(new Uint8Array(maxScoreBytes+1)));
});
test('a saved arrangement with another backing remains available without importing a second silent copy',()=>{
  const song={...score,key:score.scoreId+'.local.'+'a'.repeat(64),name:'tab.txt',trackName:'Guitar',updated:1,
    backing:{kind:'local' as const,id:'a'.repeat(64),name:'private.mp3'}};
  assert.equal(savedScore([song],score)?.key,song.key);
  assert.equal(savedScore([song],score,'abcdefghijk'),undefined);
});
