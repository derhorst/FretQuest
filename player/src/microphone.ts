import {tr} from './i18n.ts';
import {offerTuning} from './tuner.ts';
import type {GuitarListener} from 'fretquest';

let pending: {cancel:()=>void}|undefined;
export function cancelMicStart(){
  pending?.cancel();
}

// Autoplay policies can leave resume() pending until the next interaction.
// Reuse the original context and permission request on that interaction.
export async function openMic(input:Pick<GuitarListener,'start'|'stop'|'audioContext'>,button:HTMLButtonElement){
  cancelMicStart();
  const events=new AbortController();
  const options={capture:true,signal:events.signal};
  const task={cancel(){
    pending=undefined;
    events.abort();
    input.stop();
    button.disabled=false;
  }};
  pending=task;
  button.textContent=tr('Starting microphone…');
  button.disabled=false;
  const start=input.start();
  const context=input.audioContext;
  function resume(){
    if(context?.state==='suspended') void context.resume().catch(()=>{});
  }
  function showState(){
    if(pending===task) button.textContent=context?.state==='suspended'?tr('Enable microphone'):tr('Starting microphone…');
  }
  showState();
  context?.addEventListener('statechange',showState,options);
  function resumeElsewhere(event:Event){
    if(event.target!==button) resume();
  }
  window.addEventListener('pointerup',resumeElsewhere,options);
  window.addEventListener('keydown',resumeElsewhere,options);
  button.addEventListener('click',event=>{
    event.stopImmediatePropagation();
    resume();
  },options);
  try{
    await start;
    return pending===task;
  }catch(error){
    if(pending!==task) return false;
    button.textContent=tr('Start microphone');
    throw error;
  }finally{
    events.abort();
    if(pending===task) pending=undefined;
  }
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
    restore=!!pending || document.getElementById('mic')?.getAttribute('aria-pressed')==='true';
    cancelMicStart();
    stop();
  },options);
  window.addEventListener('pageshow',event=>{if(event.persisted && restore) launch();},options);
  launch();
  return ()=>{events.abort();stop();};
}
