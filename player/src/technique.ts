import type {Frame} from 'fretquest';
export type Move='hammer'|'pull'|'slide'|'bend';
export const moves={hammer:[60,62],pull:[62,60],slide:[60,64],bend:[62,63]};
export function signalReport(quiet:number[],notes:number[]){
  const sorted=quiet.slice().sort((a,b)=>a-b);
  const noise=sorted[Math.floor(sorted.length*.8)]??-100;
  const peak=Math.max(...notes);
  return {noise,peak,threshold:Math.max(-68,Math.min(-34,Math.round(noise+10))),
    quality:peak>-4?'hot':peak< -50?'low':peak-noise<16?'noise':'good'};
}

// A pitch contour is evidence for a gesture, not a way to identify a specific finger.
export class Contour {
  start=0;
  held=0;
  end=0;
  middle=false;
  last=0;
  reset(){this.held=this.end=0;this.middle=false;}
  process(frame:Pick<Frame,'pitch'|'time'|'silent'|'polyphonic'>,move:Move){
    const p=frame.pitch;
    if(frame.time-this.last>.1)this.reset();
    if(frame.silent||frame.polyphonic||!p||p.clarity<.82)return 'listen';
    this.last=frame.time;
    const [from,to]=moves[move],m=p.midi+p.cents/100;
    if(Math.abs(m-from)<.32){
      if(this.held<4)this.held++;
      this.start=frame.time;this.end=0;this.middle=false;
      return this.held>=4?'move':'listen';
    }
    const age=frame.time-this.start;
    if(this.held<4||age>1.3){this.reset();return 'listen';}
    if(Math.abs(m-to)<.3){
      if(++this.end<4)return 'move';
      const valid=move==='slide'||move==='bend'?this.middle&&age>.08:age<.52;
      this.reset();return valid?'hit':'retry';
    }
    if(m>from+.3&&m<to-.29)this.middle=true;
    this.end=0;
    return 'move';
  }
}
