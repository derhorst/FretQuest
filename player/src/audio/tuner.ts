import {writable} from 'svelte/store';
import {tr} from '../i18n/i18n.ts';
import {frequencyToMidi,type Frame,type TuningName} from 'fretted';

const key='guitar-detect.tuning-offer.v1';
export function reading(frequency:number,notes:number[],manual=-1){
  const pitch=frequencyToMidi(frequency);
  const string=manual>=0?manual:notes.reduce((best,n,i)=>
    Math.abs(n-pitch)<Math.abs(notes[best]-pitch)?i:best,0);
  const cents=Math.round(100*(pitch-notes[string]));
  return {string,cents,good:Math.abs(cents)<=5};
}

export const presets:Partial<Record<TuningName,string>>={
  standard:'Standard',dropD:'Drop D',doubleDropD:'Double Drop D',dropC:'Drop C',
  halfStepDown:tr('Half step down'),fullStepDown:tr('Whole step down'),dadgad:'DADGAD',
  openD:'Open D',openE:'Open E',openG:'Open G',openA:'Open A',openC:'Open C',
  sevenString:tr('7 strings'),baritone:tr('baritone')
};
let consume:((frame:Frame)=>void)|undefined;
export function tuningFrame(frame:Frame){
  if(!consume)return false;
  consume(frame);
  return true;
}

export const tuningOffer=writable(false);
export function offerTuning(){
  try{if(sessionStorage.getItem(key))return;}catch{/* Storage may be disabled. */}
  tuningOffer.set(true);
}

export function listenForTuning(handle:(frame:Frame)=>void){
  consume=handle;
  return ()=>{if(consume===handle)consume=undefined;};
}

export function finishTuning(){
  try{sessionStorage.setItem(key,'done');}catch{/* Storage may be disabled. */}
  consume=undefined;
  tuningOffer.set(false);
}
