import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Youtube,videoId } from '../src/sync/youtube.ts';
import {get} from 'svelte/store';
import {playDisabled,playbackReady,videoLoading} from '../src/playback/practice-state.ts';

const id='abcde_12-34';

function mockIframe(t:TestContext,Player:unknown){
  let tick!:()=>void;
  for(const [key,value] of Object.entries({window:{YT:{Player},setInterval(fn:()=>void){tick=fn;}},location:{origin:'http://localhost'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old) Object.defineProperty(globalThis,key,old); else Reflect.deleteProperty(globalThis,key);});
  }
  return ()=>tick();
}

async function waitingPlayer(t:TestContext,muted=false){
  let now=0, state=5, commands=0, active=false, time=0, deferSeek=false;
  t.mock.method(performance,'now',()=>now);
  let handlers!:{onReady(e:{target:Player}):void;onStateChange(e:{data:number}):void;onAutoplayBlocked():void};
  let player!:Player;
  class Player{
    constructor(_:unknown,options:{events:typeof handlers}){player=this;handlers=options.events;}
    cueVideoById(){}
    getVideoUrl(){return 'https://youtu.be/'+id;}
    getDuration(){return 90;}
    getCurrentTime(){return time;}
    getPlayerState(){return state;}
    getPlaybackRate(){return 1;}
    seekTo(value:number){if(!deferSeek)time=value;}
    playVideo(){commands++;}
    pauseVideo(){emit(2);}
    isMuted(){return muted;}
    mute(){muted=true;}
    unMute(){muted=false;}
    destroy(){}
  }
  function emit(data:number){state=data;handlers.onStateChange({data});}
  const tick=mockIframe(t,Player);
  function advance(ms:number){now+=ms;tick();}
  const video=new Youtube({state:v=>active=v,ready(){},seek(){},rate(){},error:assert.fail});
  await video.open({} as HTMLElement,id);
  handlers.onReady({target:player});
  emit(5);
  tick();
  const count=new AbortController();
  const prepared=video.prepare(count.signal,3);
  emit(1);
  tick();
  await prepared;
  time=3;
  advance(3000);
  assert.equal(commands,1);
  assert.equal(active,false);
  assert.equal(muted,true);
  assert.equal(video.currentTime,0);
  return {video,emit,advance,block:handlers.onAutoplayBlocked,commands:()=>commands,active:()=>active,
    silentPlay:()=>{state=1;},muted:()=>muted,abort:()=>count.abort(),
    delaySeek:()=>{deferSeek=true;},position:(s:number)=>{time=s;}};
}

test('one play gesture covers buffering, the silent count-in and the first audible attack',async t=>{
  const {video,emit,advance,commands,active,muted,delaySeek,position}=await waitingPlayer(t);
  delaySeek();
  const started=video.play();
  // An old PLAYING event or clock cannot start grading the muted preview.
  emit(1);
  advance(120);
  emit(3);
  advance(3500);
  assert.ok(muted());
  assert.equal(active(),false);
  position(0);
  emit(3);
  assert.equal(muted(),false);
  assert.equal(active(),false);
  position(.23);
  emit(1);
  await started;
  assert.equal(commands(),1);
  assert.equal(active(),true);
  assert.equal(video.currentTime,.23);
  assert.equal(video.starting,false);
});

test('cancelling during the count-in restores sound and the requested position',async t=>{
  const {video,muted,abort,commands,active}=await waitingPlayer(t);
  abort();
  assert.equal(video.currentTime,0);
  assert.equal(video.paused,true);
  assert.equal(muted(),false);
  assert.equal(active(),false);
  assert.equal(commands(),1);
});

test('a late iframe update can confirm an already advancing clock after the count-in',async t=>{
  const {video,emit,advance,position,commands,active}=await waitingPlayer(t);
  const started=video.play();
  emit(3);
  advance(850);
  position(.76);
  emit(1);
  await started;
  assert.equal(commands(),1);
  assert.equal(video.currentTime,.76);
  assert.equal(video.seeking,false);
  assert.ok(active());
});

test('a video the user had muted stays muted after the count-in',async t=>{
  const {video,emit,muted}=await waitingPlayer(t,true);
  const started=video.play();
  emit(3);
  emit(1);
  await started;
  assert.ok(muted());
});

test('a paused seek restores sound before the first resume and tolerates a delayed acknowledgement',async t=>{
  const {video,emit,advance,commands,active,muted}=await waitingPlayer(t);
  const started=video.play();
  emit(2);
  assert.equal(muted(),false);
  assert.equal(commands(),1);
  advance(120);
  assert.equal(commands(),2);
  assert.equal(video.starting,true);
  assert.equal(active(),false);
  advance(500);
  assert.equal(commands(),2);
  advance(1000);
  advance(1000);
  assert.equal(commands(),3);
  assert.equal(video.starting,true);
  assert.equal(video.needsGesture,false);
  emit(1);
  await started;
  assert.equal(video.starting,false);
  assert.ok(active());
});

test('a user pause during a paused seek cancels the pending resume',async t=>{
  const {video,emit,commands,advance,active}=await waitingPlayer(t);
  const pending=video.play();
  emit(2);
  advance(150);
  video.pause();
  await assert.rejects(pending,{name:'AbortError'});
  advance(4000);
  assert.equal(commands(),2);
  assert.equal(active(),false);
  assert.equal(video.starting,false);
});

test('YouTube does not reissue Play while buffering and accepts a missed playing event',async t=>{
  const {video,emit,advance,commands,silentPlay,active}=await waitingPlayer(t);
  const started=video.play();
  emit(3);
  advance(16000);
  assert.equal(commands(),1);
  assert.equal(active(),false);
  silentPlay();
  advance(40);
  await started;
  assert.ok(active());
});

test('a seek that finishes paused after a long buffer can still resume',async t=>{
  const {video,emit,advance,commands,active}=await waitingPlayer(t);
  const started=video.play();
  emit(3);
  advance(16000);
  emit(2);
  advance(40);
  assert.equal(commands(),2);
  assert.equal(video.starting,true);
  assert.equal(active(),false);
  emit(1);
  await started;
  assert.ok(active());
});

test('a persistently paused iframe releases Play after one retry',async t=>{
  const {video,advance,commands,emit}=await waitingPlayer(t);
  const pending=video.play();
  emit(2);
  advance(650);
  advance(1400);
  advance(10000);
  await assert.rejects(pending);
  assert.equal(commands(),3);
  assert.equal(video.starting,false);
  assert.equal(video.needsGesture,true);
  video.currentTime=10;
  assert.equal(video.needsGesture,false);
});

test('a blocked or stalled YouTube start allows a direct click without a second count-in',async t=>{
  const {video,emit,advance,commands,block}=await waitingPlayer(t);
  const blocked=video.play();
  block();
  await assert.rejects(blocked,/browser blocked/);
  advance(1000);
  assert.equal(commands(),1);
  assert.equal(video.needsGesture,true);
  const stalled=video.play();
  emit(3);
  advance(61000);
  await assert.rejects(stalled,/did not start in time/);
  assert.equal(video.buffering,false);
  assert.equal(video.starting,false);
  assert.equal(video.needsGesture,true);
  const direct=video.play();
  assert.equal(commands(),3);
  emit(1);
  await direct;
  assert.equal(video.needsGesture,false);
  video.pause();
  assert.equal(video.needsGesture,false);
});

test('pausing, seeking and closing cancel any outstanding YouTube start',async t=>{
  const {video,advance,commands}=await waitingPlayer(t);
  for(const cancel of [()=>video.pause(),()=>{video.currentTime=5;},()=>video.destroy()]){
    const pending=video.play();
    const count=commands();
    cancel();
    await assert.rejects(pending,{name:'AbortError'});
    advance(3000);
    assert.equal(commands(),count);
    assert.equal(video.starting,false);
    assert.equal(video.needsGesture,false);
  }
});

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
  t.mock.timers.enable({apis:['setTimeout']});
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
    getPlayerState(){return loading?3:1;}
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
  const tick=mockIframe(t,Player);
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
  const pending=video.prepare(cancelled.signal,3);
  assert.equal(muted,true);
  cancelled.abort();
  await assert.rejects(pending);
  assert.equal(muted,false);
  const blocked=video.prepare(new AbortController().signal,3);
  handlers.onAutoplayBlocked();
  await assert.rejects(blocked);
  video.currentTime=4;
  assert.equal(time,0);
  let ready=false;
  const prepared=video.prepare(new AbortController().signal,3).then(()=>ready=true);
  // The target may be preceded by a full 15-second pre-roll.
  now+=16500;
  t.mock.timers.tick(16500);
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
  assert.equal(muted,true);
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
  const handoff=video.play();
  handlers.onStateChange({data:1});
  await handoff;
  assert.equal(muted,false);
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
