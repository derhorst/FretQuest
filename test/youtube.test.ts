import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Youtube,videoId } from '../src/sync/youtube.ts';
import {get} from 'svelte/store';
import {playDisabled,playbackReady,videoLoading} from '../src/playback/practice-state.ts';

const id='abcde_12-34';

test('a late MIDI ready event cannot unlock the transport before YouTube is ready',()=>{
  try{
    videoLoading.set(true);
    playbackReady.set(true);
    assert.ok(get(playDisabled));
    videoLoading.set(false);
    assert.equal(get(playDisabled),false);
    videoLoading.set(true);
    assert.ok(get(playDisabled));
  }finally{playbackReady.set(false);videoLoading.set(false);}
});

test('YouTube watch, share, embed and shorts links share one marker key',()=>{
  for(const url of ['www.youtube.com/watch?v='+id+'&t=10','youtu.be/'+id+'?si=anything',
    'www.youtube-nocookie.com/embed/'+id,'m.youtube.com/shorts/'+id])
    assert.equal(videoId('https://'+url),id);
  for(const url of ['https://youtube.com.example.org/watch?v='+id,'https://youtu.be/bad','javascript:alert(1)','https://youtube.com/watch?list='+id])
    assert.equal(videoId(url),null);
});

test('YouTube clock follows native playback, seeks, rate and end events',async t=>{
  let time=0, rate=1, duration=0, active=false, ended=false, destroyed=false;
  let now=0;
  t.mock.method(performance,'now',()=>now);
  let tick!:()=>void;
  let handlers!:{onReady(e:{target:Player}):void;onStateChange(e:{data:number}):void;onPlaybackRateChange(e:{data:number}):void;onAutoplayBlocked():void};
  const seeks:number[]=[],pendingRates:number[]=[];
  let delayed=false;
  let player!:Player,cued='',muted=false,loading=true;
  class Player {
    constructor(_:unknown,options:{events:typeof handlers}){player=this;handlers=options.events;}
    cueVideoById(value:string){cued=value;}
    mute(){muted=true;}
    unMute(){muted=false;}
    isMuted(){return muted;}
    getDuration(){return 188;}
    getCurrentTime(){return time;}
    getPlaybackRate(){return rate;}
    getAvailablePlaybackRates(){return [.5,1];}
    setPlaybackRate(data:number){
      if(delayed)pendingRates.push(data);
      else handlers.onPlaybackRateChange({data});
    }
    seekTo(value:number){time=value;}
    playVideo(){handlers.onStateChange({data:loading?3:1});}
    pauseVideo(){handlers.onStateChange({data:2});}
    getVideoUrl(){return 'https://youtu.be/'+id;}
    destroy(){destroyed=true;}
  }
  for(const [key,value] of Object.entries({window:{YT:{Player},setInterval(fn:()=>void){tick=fn;}},location:{origin:'http://localhost'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old) Object.defineProperty(globalThis,key,old); else Reflect.deleteProperty(globalThis,key);});
  }
  const video=new Youtube({ready:d=>duration=d,state:(v,e)=>{active=v;ended=e;},seek:s=>seeks.push(s),rate:r=>rate=r,error:assert.fail});
  await video.open({} as HTMLElement,id);
  handlers.onReady({target:player});
  assert.equal(cued,id);
  tick();
  assert.equal(duration,0);
  handlers.onStateChange({data:5});
  tick();
  assert.equal(duration,188);
  assert.equal(video.needsBuffer,true);
  const cancelled=new AbortController();
  const pending=video.prepare(cancelled.signal);
  assert.equal(muted,true);
  cancelled.abort();
  await assert.rejects(pending);
  assert.equal(muted,false);
  const blocked=video.prepare(new AbortController().signal);
  handlers.onAutoplayBlocked();
  await assert.rejects(blocked);
  video.currentTime=4;
  assert.equal(time,0);
  let ready=false;
  const prepared=video.prepare(new AbortController().signal).then(()=>ready=true);
  now+=2000;
  tick();
  await Promise.resolve();
  assert.equal(ready,false);
  assert.equal(active,false);
  time=4.23;
  loading=false;
  handlers.onStateChange({data:1});
  tick();
  await prepared;
  assert.equal(active,false);
  assert.equal(muted,false);
  assert.equal(video.currentTime,4);
  assert.equal(video.needsBuffer,false);
  assert.deepEqual(seeks,[]);
  // Return to Play before the iframe has confirmed the practice speed.
  delayed=true;
  video.playbackRate=.5;
  video.playbackRate=1;
  assert.deepEqual(pendingRates,[.5,1]);
  for(const data of pendingRates)handlers.onPlaybackRateChange({data});
  assert.equal(rate,1);
  delayed=false;
  await video.play();
  assert.ok(active);
  video.playbackRate=.5;
  assert.equal(rate,.5);
  video.currentTime=12;
  tick();
  assert.equal(video.currentTime,12);
  time=26;
  tick();
  assert.deepEqual(seeks,[26]);
  video.setReplays([{from:8,to:16}]);
  video.currentTime=15.9;
  tick();
  time=16.01;
  tick();
  assert.equal(time,8);
  assert.equal(video.currentTime,16);
  tick();
  assert.equal(video.seeking,false);
  assert.deepEqual(seeks,[26]);
  video.currentTime=19;
  assert.equal(time,11);
  assert.equal(video.currentTime,19);
  video.currentTime=26;
  assert.equal(time,18);
  tick();
  video.currentTime=0;
  tick();
  assert.equal(time,0);
  video.playbackRate=1;
  video.setReplays([{from:152.855,to:164}]);
  video.currentTime=163.95;
  tick();
  now+=80;
  time=164.03;
  tick();
  assert.equal(time,152.855);
  // A stale pre-seek timestamp while buffering, then a late confirmation.
  time=164.03;
  handlers.onStateChange({data:3});
  now+=1800;
  tick();
  assert.equal(video.currentTime,164);
  time=152.855;
  handlers.onStateChange({data:1});
  assert.equal(video.currentTime,164);
  assert.equal(video.seeking,false);
  assert.deepEqual(seeks,[26]);
  video.setReplays([]);
  video.currentTime=19;
  assert.equal(time,19);
  handlers.onStateChange({data:3});
  assert.equal(active,false);
  handlers.onStateChange({data:0});
  assert.ok(ended);
  video.destroy();
  assert.ok(destroyed);
});

test('public YouTube links contain only distinct valid video IDs',async()=>{
  const {relatedVideos}=await import('../src/sync/video-id.ts');
  assert.deepEqual(relatedVideos([id,id,'bad',null,'https://youtu.be/'+id]),[id]);
  assert.deepEqual(relatedVideos({video:id}),[]);
});
