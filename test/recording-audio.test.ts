import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importSamples,RecordingAudio} from '../src/sync/recording-audio.ts';

function fixture(){
  const work={decodes:0,channels:0};
  const audio=new RecordingAudio(new File([],'take.ogg'),false,async()=>{
    work.decodes++;
    return {
      sampleRate:800,length:4,duration:.005,numberOfChannels:2,
      getChannelData(channel:number){
        work.channels++;
        return new Float32Array(channel ? [0,0,1,0] : [.5,0,0,0]);
      }
    };
  });
  return {audio,work};
}

test('playback with known duration and a hidden waveform does not decode audio',async()=>{
  const {audio,work}=fixture();
  assert.equal(await audio.duration(187.21),187.21);
  assert.equal(await audio.waveform(()=>false),undefined);
  assert.deepEqual(work,{decodes:0,channels:0});
  assert.equal(await audio.duration(Infinity),.005);
  assert.deepEqual(work,{decodes:1,channels:0});
});

test('the import worker receives one transferable mono mix and cancellation skips mixing',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'OfflineAudioContext');
  t.after(()=>original?Object.defineProperty(globalThis,'OfflineAudioContext',original):Reflect.deleteProperty(globalThis,'OfflineAudioContext'));
  let reads=0;
  const controller=new AbortController();
  class Decoder {
    async decodeAudioData(){
      return {duration:2/22050,length:2,numberOfChannels:2,getChannelData(channel:number){
        reads++;
        return new Float32Array(channel?[0,-1]:[1,.5]);
      }};
    }
  }
  Object.defineProperty(globalThis,'OfflineAudioContext',{value:Decoder,configurable:true});
  const file=new File([],'take.mp3');
  const result=await importSamples(file,controller.signal);
  const copy=structuredClone(result,{transfer:[result.samples.buffer]});
  assert.equal(result.samples.byteLength,0);
  assert.deepEqual(copy.samples,new Float32Array([.5,-.25]));
  assert.equal(copy.duration,2/22050);
  const cancelled=importSamples(file,controller.signal);
  controller.abort();
  await assert.rejects(cancelled,{name:'AbortError'});
  assert.equal(reads,2);
});

test('opening the editor shares one decode with sync and reuses the multichannel peaks',async()=>{
  const {audio,work}=fixture();
  const [wave,analysis]=await Promise.all([audio.waveform(()=>true),audio.analysis()]);
  assert.deepEqual(wave,new Float32Array([.5,1]));
  assert.deepEqual(new Float32Array(await analysis.pcm.arrayBuffer()),new Float32Array([.25,0,.5,0]));
  assert.equal(await audio.waveform(()=>true),wave);
  assert.equal(await audio.analysis(),analysis);
  assert.deepEqual(work,{decodes:1,channels:4});
});

test('closing the editor during decoding skips peak calculation without stopping automatic sync',async()=>{
  const {audio,work}=fixture();
  let visible=true;
  const wave=audio.waveform(()=>visible);
  const analysis=audio.analysis();
  visible=false;
  assert.equal(await wave,undefined);
  assert.equal((await analysis).pcm.size,16);
  assert.deepEqual(work,{decodes:1,channels:2});
  assert.deepEqual(await audio.waveform(()=>true),new Float32Array([.5,1]));
});
