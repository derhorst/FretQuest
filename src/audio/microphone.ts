import {tr} from '../i18n/i18n.ts';
import {get,writable,type Readable} from 'svelte/store';
import {offerTuning} from './tuner.ts';
import type {GuitarListener} from 'fretted';

export type MicState='off'|'starting'|'gesture'|'on'|'blocked'|'missing'|'busy'|'unavailable'|'insecure'|'device';
export const signalQuality=writable<'idle'|'hot'|'quiet'|'ok'>('idle');
export const micState=writable<MicState>('off');
export const micHelp:Partial<Record<MicState,string>>={
  blocked:tr('Allow microphone access in your browser.'),
  missing:tr('Connect a microphone or audio interface.'),
  device:tr('Choose an available input in Settings.'),
  busy:tr('Close other apps using your microphone.'),
  insecure:tr('Open Fretted via HTTPS or localhost to use your mic.'),
  unavailable:tr('Check the microphone and browser permissions.'),
  starting:tr('Confirm microphone access in your browser.'),
};
export function micFailure(error:unknown):MicState{
  if(globalThis.isSecureContext===false)return 'insecure';
  switch((error as Error)?.name){
    case 'NotAllowedError':case 'SecurityError':return 'blocked';
    case 'NotFoundError':return 'missing';
    case 'OverconstrainedError':return 'device';
    case 'NotReadableError':case 'AbortError':return 'busy';
    default:return 'unavailable';
  }
}

let pending: {cancel:()=>void}|undefined;
let active:GuitarListener|undefined;
/** Borrow the existing capture clock without opening a second microphone. */
export function liveInput(){
  if(active?.running)return active;
}
export function cancelMicStart(){
  active=undefined;
  pending?.cancel();
  micState.set('off');
}

// A stalled player must not permanently block microphone practice.
async function waitForPlayer(ready:Readable<boolean>,signal:AbortSignal){
  let release!:()=>void;
  const wait=new Promise<void>(resolve=>{release=resolve;});
  const unsubscribe=ready.subscribe(value=>{if(value)release();});
  const timer=setTimeout(release,2000);
  signal.addEventListener('abort',release);
  await wait;
  clearTimeout(timer);
  unsubscribe();
  signal.removeEventListener('abort',release);
}

// Autoplay policies can leave resume() pending until the next interaction.
// Reuse the original context and permission request on that interaction.
export async function openMic(input:Pick<GuitarListener,'start'|'stop'|'audioContext'>,
  button=document.getElementById('mic') as HTMLButtonElement,ready?:Readable<boolean>){
  cancelMicStart();
  const events=new AbortController();
  const options={capture:true,signal:events.signal};
  const task={cancel(){
    pending=undefined;
    events.abort();
    input.stop();
  }};
  pending=task;
  micState.set('starting');
  try{
    if(ready&&!get(ready)){
      await waitForPlayer(ready,events.signal);
      if(pending!==task)return false;
    }
    const start=input.start();
    const context=input.audioContext;
    function resume(){
      if(context?.state==='suspended')void context.resume().catch(()=>{});
    }
    function showState(){
      if(pending===task)micState.set(context?.state==='suspended'?'gesture':'starting');
    }
    showState();
    context?.addEventListener('statechange',showState,options);
    window.addEventListener('pointerup',resume,options);
    window.addEventListener('keydown',resume,options);
    button.addEventListener('click',event=>{
      event.stopImmediatePropagation();
      resume();
    },options);
    await start;
    if(pending!==task)return false;
    micState.set('on');
    return true;
  }catch(error){
    if(pending===task)micState.set(micFailure(error));
    return false;
  }finally{
    events.abort();
    if(pending===task)pending=undefined;
  }
}

// Device removal and revoked browser permissions can end a live track.
export function watchMic(input:GuitarListener,stop:()=>void){
  active=input;
  let last=0,peak=-100;
  signalQuality.set('idle');
  input.on('frame',f=>{
    peak=Math.max(peak,f.levelDb);
    if(f.time-last<.8)return;
    signalQuality.set(peak>-4?'hot':peak< -70?'idle':peak< -48?'quiet':'ok');
    peak=-100;last=f.time;
  });
  input.on('inputEnded',()=>{
    stop();
    micState.set('missing');
  });
}

export function autoMic(start:()=>void,stop:()=>void){
  const events=new AbortController();
  const options={signal:events.signal};
  offerTuning();
  let restore=false;
  const launch=()=>{
    if(document.visibilityState==='visible') start();
    else document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible') start();
    },{once:true,...options});
  };
  window.addEventListener('pagehide',()=>{
    restore=!!pending || get(micState)==='on';
    stop();
  },options);
  window.addEventListener('pageshow',event=>{if(event.persisted && restore) launch();},options);
  launch();
  return ()=>{events.abort();stop();};
}
