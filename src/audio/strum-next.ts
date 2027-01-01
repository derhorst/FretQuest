import {writable} from 'svelte/store';
import type {Frame} from 'fretted';

type Input=Pick<Frame,'time'|'levelDb'|'onset'|'polyphonic'>;
const quietDuration=.75;
export class StrumGesture {
  private quietSince?:number;
  private attack?:number;
  private rise?:number;
  private last=-Infinity;
  private peak=-Infinity;
  private readonly chordFrames:number[]=[];
  ready=false;
  private retry?:'missed'|'hot';

  get phase(){
    if(this.attack!==undefined)return 'checking';
    return this.ready?'ready':this.retry??'mute';
  }
  get progress(){
    if(this.ready)return 1;
    return this.quietSince===undefined?0:Math.min(1,(this.last-this.quietSince)/quietDuration);
  }

  reset(){
    this.quietSince=this.attack=this.rise=undefined;
    this.ready=false;
    this.retry=undefined;
    this.peak=-Infinity;
    this.chordFrames.length=0;
  }

  process(frame:Input){
    const {time,levelDb}=frame;
    if(time<this.last || time-this.last>.2)this.reset();
    this.last=time;
    if(this.attack!==undefined){
      const age=time-this.attack;
      if(age<.15)this.peak=Math.max(this.peak,levelDb);
      // Clipping can obscure the first pitches. Automatic gain control may
      // then turn down the ringing strings before their pitches are clear.
      const strong=this.peak>=-15;
      if(age>(strong ? .5 : .32)){
        const hot=this.peak>=-4;
        this.reset();
        this.retry=hot?'hot':'missed';
      }else if(age>=.09 && levelDb>=(strong?-38:-31) && frame.polyphonic){
        // Tolerate a dropped pitch estimate, but require a sustained chord.
        while(this.chordFrames.length && time-this.chordFrames[0]>.065)this.chordFrames.shift();
        this.chordFrames.push(time);
        if(this.chordFrames.length>=3){this.reset();return true;}
      }
      return false;
    }
    if(this.ready && (frame.onset || levelDb>-45)){
      // The level and onset detectors use different analysis windows.
      this.rise??=time;
      if(frame.onset || levelDb>=-18){
        this.attack=time;
        this.peak=levelDb;
      }else if(time-this.rise>.06)this.reset();
    }else if(levelDb<=-45){
      this.rise=undefined;
      this.quietSince??=time;
      this.ready=time-this.quietSince>=quietDuration;
      if(this.ready)this.retry=undefined;
    }else this.quietSince=undefined;
    return false;
  }
}

const gesture=new StrumGesture();
type Hint=Pick<StrumGesture,'phase'|'progress'>;
export const strumHint=writable<Hint|undefined>();
let hint:Hint|undefined;
let blockedUntil=-Infinity;
export function resetStrum(){
  gesture.reset();
  blockedUntil=-Infinity;
  hint=undefined;
  strumHint.set(undefined);
}

export function strumNext(frame:Frame,button:HTMLElement,enabled:boolean){
  if(frame.time<blockedUntil)return true;
  if(!enabled || document.hidden || document.querySelector('dialog[open]') || button.closest('[hidden]')){
    if(hint)resetStrum();
    return false;
  }
  if(gesture.process(frame)){
    resetStrum();
    blockedUntil=frame.time+.35;
    button.click();
    return true;
  }
  const {phase,progress}=gesture;
  if(hint?.phase!==phase||hint.progress!==progress){
    hint={phase,progress};
    strumHint.set(hint);
  }
  return false;
}
