import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GuitarListener} from '../src/listener.ts';
import {openMic,cancelMicStart} from '../player/src/audio/microphone.ts';

function replace(target:object,key:string,value:unknown){
  const before=Object.getOwnPropertyDescriptor(target,key);
  Object.defineProperty(target,key,{value,configurable:true});
  return ()=>before?Object.defineProperty(target,key,before):Reflect.deleteProperty(target,key);
}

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
  const {micState}=await import('../player/src/audio/microphone.ts');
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
  const {micState,watchMic}=await import('../player/src/audio/microphone.ts');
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
