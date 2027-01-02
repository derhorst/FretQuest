import {TempoModePractice,type Frame,type JudgeOptions,type PracticeMatcher,type PracticeTarget} from 'fretted';
import {scheduleClick} from '../audio/count-in.ts';
import type {TimingMark} from '../notation/score-overlay.ts';
import type {Lesson} from './course.ts';
import {exampleRhythm,lessonMeter,pickingFinger} from './lesson-rhythm.ts';

export function rhythmPlan(lesson:Lesson,bpm:number,keepPulse=!!lesson.keepPulse){
  const {perBar,meter,duration}=lessonMeter(lesson);
  const compound=meter==='6 8';
  const beats=compound?2:Number(meter.split(' ')[0]);
  const division=compound?3:duration===8||lesson.strum?.includes('U')?2:1;
  const beat=60/bpm;
  const bar=beats*beat;
  let elapsed=0;
  // Use exactly the spacing of the example, including silent hand movements.
  const times=exampleRhythm(lesson,bpm).map(({spacing})=>{
    const time=elapsed;
    elapsed+=spacing;
    return time;
  });
  const slots=times.slice(0,perBar).map(t=>Math.round(t*division/beat));
  const counts=Array.from({length:beats*division},(_,i)=>
    compound?String(i+1):i%division?'&':String(1+i/division));
  const labels=slots.map(i=>counts[i]==='&'?counts[i-1]+' &':counts[i]);
  // Adjacent eighths must always have separate attack windows.
  const window=Math.min(keepPulse ? .32 : .25,.48*beat/division);
  const onTime=Math.min(keepPulse ? .22 : .16,window*.8);
  return {beat,bar,beats,division,perBar,times,slots,counts,labels,window,onTime,keepPulse};
}

export type RhythmPlan=ReturnType<typeof rhythmPlan>;
// The hand and the metronome share one clock grid. A silent pass occupies
// a slot but does not advance the attack index or the picking sequence.
export function handMarks(lesson:Lesson,plan:RhythmPlan,index:number){
  if(!lesson.strum&&!lesson.picking)return;
  const start=index-index%plan.perBar;
  return plan.counts.map((_,slot)=>{
    const attack=plan.slots.indexOf(slot);
    if(attack<0)return '–';
    if(lesson.strum)return lesson.strum[slot*2/plan.division]==='U'?'↑':'↓';
    const note=lesson.steps[start+attack];
    return note?pickingFinger(note).symbol:'–';
  });
}

export type RhythmVerdict=
  | {type:'hit'|'missed'|'extra'|'wrong'|'pause'}
  | {type:'early'|'late';ms:number};

// In continuous practice the clock advances the cursor, even through a missed
// pickup. Require some playing in each bar so silence cannot finish a lesson.
export function rhythmAttempt(plan:RhythmPlan,from:number,targets:PracticeTarget[],
  matcher:PracticeMatcher|undefined,options:JudgeOptions,report:(result:RhythmVerdict)=>void,
  mark?:(step:number,mark:TimingMark)=>void){
  const remaining=targets.slice(from).map((target,i)=>({...target,time:plan.times[from+i]-plan.times[from]}));
  const judge=matcher&&new TempoModePractice(matcher,remaining,{
    ...options,window:plan.window,onTime:plan.onTime,allowChangeNoise:true
  });
  let next=0,ended=false,joined=false;
  function verdict(result:RhythmVerdict,offset?:number){
    if(ended)return;
    // Record the actual target before advancing, rewinding or pausing. Extra
    // attacks fall between notes and must not colour the next written beat.
    if(result.type!=='extra'&&result.type!=='pause'){
      mark?.(from+next,{result:result.type==='hit'?'onTime':result.type,offset});
    }
    if(plan.keepPulse){
      if(result.type!=='extra'){
        if(result.type==='hit'||result.type==='early'||result.type==='late')joined=true;
        next++;
        if(next%plan.perBar===0){
          if(!joined)result={type:'pause'};
          joined=false;
        }
      }
      ended=result.type==='pause'||next===remaining.length;
    }else{
      if(result.type==='hit')next++;
      ended=result.type!=='hit'||next===remaining.length;
    }
    report(result);
  }
  function timing(offset:number){
    if(Math.abs(offset)<=plan.onTime)verdict({type:'hit'},offset);
    else verdict({type:offset<0?'early':'late',ms:Math.round(Math.abs(offset)*1000)},offset);
  }
  return {
    frame(frame:Frame,time:number){
      if(!judge||ended||time < -plan.window)return;
      for(const event of judge.process(frame,time)){
        if(event.type==='finished')continue;
        if(event.type==='extra'){
          if(event.heard.length)verdict({type:'extra'});
        }else{
          while(!ended&&event.index>next)verdict({type:'missed'});
          if(ended)break;
          if(event.index<next)continue;
          if(event.type==='missed')verdict({type:'missed'});
          else if(event.type==='wrong')verdict({type:'wrong'},event.offset);
          else timing(event.offset);
        }
        if(ended)break;
      }
    },
    // Without a microphone the player taps the rhythm, with the same deadlines.
    touch(time:number,tap:boolean){
      if(judge||ended||time < -plan.window)return;
      while(!ended&&time-remaining[next].time>plan.window)verdict({type:'missed'});
      if(ended||!tap)return;
      const offset=time-remaining[next].time;
      if(offset < -plan.window)verdict({type:'extra'});
      else timing(offset);
    }
  };
}

// Schedule a finite round on the microphone's Web Audio clock. UI refreshes
// never determine click times or microphone onset timestamps.
export function rhythmClock(ctx:AudioContext,plan:RhythmPlan,from:number,delay:number,
  display:(slot:number,counting:boolean,time:number)=>void,volume?:number){
  const start=ctx.currentTime+delay;
  const downbeat=start+plan.bar;
  const bars=Math.ceil((plan.times.length-from)/plan.perBar);
  const clicks=Array.from({length:(bars+1)*plan.beats},(_,i)=>
    scheduleClick(ctx,start+i*plan.beat,i%plan.beats===0,volume));
  const timer=setInterval(()=>{
    const now=ctx.currentTime;
    const slot=Math.floor((now-start)*plan.division/plan.beat);
    display(slot<0?-1:slot%plan.counts.length,now<downbeat,now-downbeat);
  },20);
  return {downbeat,stop(){
    clearInterval(timer);
    clicks.forEach(node=>node.stop());
  }};
}
