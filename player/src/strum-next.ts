import {tr} from './i18n.ts';
import type {Frame} from 'fretquest';

type Input=Pick<Frame,'time'|'levelDb'|'onset'|'polyphonic'>;
export class StrumGesture {
  private quietSince?:number;
  private attack?:number;
  private last=-Infinity;
  private frames=0;
  ready=false;

  reset(){
    this.quietSince=this.attack=undefined;
    this.ready=false;
    this.frames=0;
  }

  process(frame:Input){
    const {time,levelDb}=frame;
    if(time<this.last || time-this.last>.2)this.reset();
    this.last=time;
    if(this.attack!==undefined){
      const age=time-this.attack;
      if(age>.32)this.reset();
      else {
        // The onset precedes the peak level. Require a sustained chord,
        // not an isolated tap or one more note from the preceding exercise.
        if(age>=.09){
          this.frames=levelDb>=-31 && frame.polyphonic ? this.frames+1 : 0;
          if(this.frames>=3){this.reset();return true;}
        }
        return false;
      }
    }
    if(this.ready && frame.onset){
      this.attack=time;
    }else if(levelDb<=-45){
      this.quietSince??=time;
      this.ready=time-this.quietSince>=.75;
    }else this.reset();
    return false;
  }
}

const gesture=new StrumGesture();
let hint:HTMLElement|undefined;
let blockedUntil=-Infinity;
export function resetStrum(){
  gesture.reset();
  blockedUntil=-Infinity;
  hint?.remove();
  hint=undefined;
}

export function strumNext(frame:Frame,button:HTMLElement,enabled:boolean){
  if(frame.time<blockedUntil)return true;
  if(!enabled || document.hidden || document.querySelector('dialog[open]') || button.closest('[hidden]')){
    if(hint)resetStrum();
    return false;
  }
  if(!hint){
    hint=document.createElement('div');
    hint.className='strumHint';
    button.parentElement!.append(hint);
  }
  if(gesture.process(frame)){
    resetStrum();
    blockedUntil=frame.time+.35;
    button.click();
    return true;
  }
  const text=gesture.ready?tr('Bereit · Jetzt kräftig über mehrere Saiten streichen für „Weiter“'):tr('Für „Weiter“ die Saiten kurz abdämpfen');
  if(hint.textContent!==text){
    hint.textContent=text;
    hint.classList.toggle('ready',gesture.ready);
  }
  return false;
}
