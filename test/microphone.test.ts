import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GuitarListener} from '../src/listener.ts';
import {openMic,cancelMicStart} from '../player/src/microphone.ts';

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
