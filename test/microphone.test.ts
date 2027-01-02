import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writable} from 'svelte/store';
import {GuitarListener} from '../src/engine/listener.ts';
import {openMic,cancelMicStart} from '../src/audio/microphone.ts';

function replace(target:object,key:string,value:unknown){
  const before=Object.getOwnPropertyDescriptor(target,key);
  Object.defineProperty(target,key,{value,configurable:true});
  return ()=>before?Object.defineProperty(target,key,before):Reflect.deleteProperty(target,key);
}

function playerFixture(){
  let subscribed=false;
  const ready=writable(false,()=>{
    subscribed=true;
    return ()=>{subscribed=false;};
  });
  let starts=0;
  const input={audioContext:null,start:async()=>{starts++;},stop(){}};
  const button=new EventTarget() as HTMLButtonElement;
  return {open:()=>openMic(input,button,ready),ready,subscribed:()=>subscribed,starts:()=>starts};
}

test('capture waits for synth initialization only on a cold start',async t=>{
  t.after(replace(globalThis,'window',new EventTarget()));
  t.after(cancelMicStart);
  const player=playerFixture();
  const first=player.open();
  assert.equal(player.starts(),0);
  assert.ok(player.subscribed());
  player.ready.set(true);
  assert.equal(await first,true);
  assert.equal(player.starts(),1);
  assert.equal(player.subscribed(),false);
  const next=player.open();
  assert.equal(player.starts(),2);
  assert.equal(await next,true);
});

test('cancelling while the output loads never opens a late microphone',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const player=playerFixture();
  const pending=player.open();
  cancelMicStart();
  assert.equal(await pending,false);
  assert.equal(player.subscribed(),false);
  player.ready.set(true);
  t.mock.timers.tick(3000);
  assert.equal(player.starts(),0);
});

test('a stalled synth does not block recording practice or start capture twice',async t=>{
  t.after(replace(globalThis,'window',new EventTarget()));
  t.after(cancelMicStart);
  t.mock.timers.enable({apis:['setTimeout']});
  const player=playerFixture();
  const pending=player.open();
  t.mock.timers.tick(2000);
  assert.equal(await pending,true);
  assert.equal(player.subscribed(),false);
  player.ready.set(true);
  assert.equal(player.starts(),1);
});

test('permission precedes audio activation and late tracks are released',t=>{
  let grant!: (stream:unknown)=>void;
  let stopped=false;
  class Suspended extends EventTarget {
    state='suspended';
    resume(){return new Promise(()=>{});}
    close(){this.state='closed';}
  }
  t.after(replace(globalThis,'AudioContext',Suspended));
  t.after(replace(globalThis,'window',new EventTarget()));
  t.after(replace(navigator,'mediaDevices',{getUserMedia:()=>new Promise(resolve=>{grant=resolve;})}));
  const opening=openMic(new GuitarListener(),new EventTarget() as HTMLButtonElement);
  assert.equal(typeof grant,'function');
  cancelMicStart();
  grant({getTracks:()=>[{stop(){stopped=true;}}]});
  return opening.then(ok=>{assert.equal(ok,false);assert.equal(stopped,true);});
});

test('activation click resumes the existing request and subsequent clicks can stop',async t=>{
  t.after(replace(globalThis,'window',new EventTarget()));
  const button=new EventTarget() as HTMLButtonElement;
  let activate!:()=>void;
  const input={
    audioContext:Object.assign(new EventTarget(),{state:'suspended',resume:async()=>activate()}),
    start:()=>new Promise<void>(resolve=>{activate=resolve;})
  };
  const opening=openMic(input as unknown as GuitarListener,button);
  let clicks=0;
  button.addEventListener('click',()=>clicks++);
  button.dispatchEvent(new Event('click'));
  assert.equal(await opening,true);
  assert.equal(clicks,0);
  button.dispatchEvent(new Event('click'));
  assert.equal(clicks,1);
});

test('permission and device failures give distinct prompts and retry clears the prompt',async t=>{
  const {get}=await import('svelte/store');
  const {micState}=await import('../src/audio/microphone.ts');
  t.after(replace(globalThis,'window',new EventTarget()));
  t.after(cancelMicStart);
  const button=new EventTarget() as HTMLButtonElement;
  for(const [name,state] of Object.entries({
    NotAllowedError:'blocked',NotFoundError:'missing',NotReadableError:'busy',
    OverconstrainedError:'device',Error:'unavailable'
  })){
    const input={audioContext:null,start:async()=>{throw new DOMException('test',name);},stop(){}};
    assert.equal(await openMic(input,button),false);
    assert.equal(get(micState),state);
  }
  assert.equal(await openMic({audioContext:null,start:async()=>{},stop(){}},button),true);
  assert.equal(get(micState),'on');
  cancelMicStart();
  assert.equal(get(micState),'off');
});

test('a disconnected input stops scoring and requests a new device',async t=>{
  const {get}=await import('svelte/store');
  const {micState,watchMic}=await import('../src/audio/microphone.ts');
  const input=new GuitarListener();
  const track=Object.assign(new EventTarget(),{stop(){}});
  class Suspended extends EventTarget {
    state='suspended';
    resume(){return Promise.resolve();}
    close(){this.state='closed';}
    createMediaStreamSource(){return {};}
  }
  t.after(replace(globalThis,'AudioContext',Suspended));
  t.after(replace(navigator,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})}));
  t.after(cancelMicStart);
  let stopped=false;
  watchMic(input,()=>{stopped=true;});
  const opening=input.start();
  await Promise.resolve();
  track.dispatchEvent(new Event('ended'));
  await assert.rejects(opening);
  assert.equal(stopped,true);
  assert.equal(get(micState),'missing');
});
