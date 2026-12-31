import {writable} from 'svelte/store';
import {tr} from '../i18n/i18n.ts';
import {frequencyToMidi,type Frame,type TuningName,type GuitarListener,type Peak} from 'fretted';

const key='guitar-detect.tuning-offer.v1';
export function reading(frequency:number,notes:readonly number[],manual=-1){
  const pitch=frequencyToMidi(frequency);
  const string=manual>=0?manual:notes.reduce((best,n,i)=>
    Math.abs(n-pitch)<Math.abs(notes[best]-pitch)?i:best,0);
  const cents=Math.round(100*(pitch-notes[string]));
  return {string,cents,good:Math.abs(cents)<=5};
}

// The mixture of B3 and E4 has a common period near E2. When strings
// overlap, follow their measured fundamentals instead of that shared period.
function stringPeaks(peaks:readonly Peak[],notes:readonly number[]){
  const candidates=new Map<number,Peak>();
  const floor=peaks.reduce((max,p)=>Math.max(max,p.amplitude),0)*.06;
  for(const peak of peaks){
    if(peak.amplitude<floor)continue;
    const {string,cents}=reading(peak.frequency,notes);
    if(Math.abs(cents)>150 || (candidates.get(string)?.amplitude??0)>=peak.amplitude)continue;
    // A lower E alone also has strong peaks at B3 and E4. Don't promote
    // harmonics of an audible lower fundamental to separate open strings.
    const harmonic=peaks.some(p=>{
      if(p.frequency>peak.frequency*.55 || p.amplitude<peak.amplitude*.3)return false;
      const ratio=peak.frequency/p.frequency;
      return Math.abs(ratio/Math.round(ratio)-1)<(p.frequency<130?.04:.018);
    });
    if(harmonic)continue;
    // Close bass fundamentals can interfere. Their second harmonics are
    // further apart and give a steadier reading while both are ringing.
    const second=peaks.find(p=>p.amplitude>peak.amplitude*.08 &&
      Math.abs(p.frequency/(2*peak.frequency)-1)<(peak.frequency<130?.04:.018));
    if(second && peak.frequency<210)candidates.set(string,{...peak,frequency:second.frequency/2});
    else if(second || peaks.some(p=>p.amplitude>peak.amplitude*.08 &&
      Math.abs(p.frequency/(3*peak.frequency)-1)<.018))candidates.set(string,peak);
  }
  return candidates;
}

export class TunerTracker {
  private previous:readonly Peak[]=[];
  private active=-1;
  private update=-Infinity;
  private attack=-Infinity;

  reset(){
    this.previous=[];
    this.active=-1;
    this.update=this.attack=-Infinity;
  }

  // Undefined keeps the meter steady between updates. Null clears it.
  process(frame:Frame,peaks:readonly Peak[],notes:readonly number[],manual=-1){
    const {time,pitch}=frame;
    if(time<this.update || time<this.attack)this.reset();
    if(frame.silent){
      this.reset();
      return null;
    }
    // Observe every attack, including those between the 20 Hz UI updates.
    // Keep the pre-pick spectrum until the analysis window has settled.
    if(frame.onset)this.attack=time;
    if(time-this.attack<.075 || time-this.update<.05)return;
    this.update=time;
    const current=stringPeaks(peaks,notes);
    // Compare with the raw spectrum. An overtone can briefly look like a
    // separate string when two close bass peaks interfere with each other.
    const fresh=[...current].filter(([,p])=>!this.previous.some(old=>
      Math.abs(old.frequency/p.frequency-1)<.06 && old.amplitude*1.6>=p.amplitude));
    this.previous=peaks;

    let hz:number|undefined;
    if(current.size<=1 && !frame.polyphonic && pitch){
      hz=pitch.frequency;
    }else if(manual>=0){
      hz=current.get(manual)?.frequency;
    }else{
      // A single new string wins even if quieter. Multiple new strings
      // together are ambiguous and cannot earn an automatic tuning check.
      if(fresh.length===1)hz=fresh[0][1].frequency;
      else if(!fresh.length)hz=current.get(this.active)?.frequency;
      else this.active=-1;
    }
    if(!hz)return null;
    const result=reading(hz,notes,manual);
    this.active=result.string;
    return {...result,hz};
  }
}

export const presets:Partial<Record<TuningName,string>>={
  standard:'Standard',dropD:'Drop D',doubleDropD:'Double Drop D',dropC:'Drop C',
  halfStepDown:tr('Half step down'),fullStepDown:tr('Whole step down'),dadgad:'DADGAD',
  openD:'Open D',openE:'Open E',openG:'Open G',openA:'Open A',openC:'Open C',
  sevenString:tr('7 strings'),baritone:tr('baritone')
};
type TuningHandler=(frame:Frame,peaks:readonly Peak[])=>void;
let consume:TuningHandler|undefined;
export function tuningFrame(frame:Frame,listener:GuitarListener|null|undefined){
  if(!consume)return false;
  consume(frame,listener?.analyzer?.spectralPeaks??[]);
  return true;
}

export const tuningOffer=writable(false);
export function offerTuning(){
  try{if(sessionStorage.getItem(key))return;}catch{/* Storage may be disabled. */}
  tuningOffer.set(true);
}

export function listenForTuning(handle:TuningHandler){
  consume=handle;
  return ()=>{if(consume===handle)consume=undefined;};
}

export function finishTuning(){
  try{sessionStorage.setItem(key,'done');}catch{/* Storage may be disabled. */}
  consume=undefined;
  tuningOffer.set(false);
}
