import {scheduleClick} from '../audio/count-in.ts';
import type {RhythmPlan} from './rhythm-practice.ts';

type Round={
  plan:RhythmPlan;
  first:number;
  from:number;
  downbeat:number;
  attack:number;
  countStart?:number;
  end:number;
  next?:number;
};

export type RhythmPlayback={ctx:AudioContext;current:Round;previous?:Round};
export type RhythmJump={step:number;anchor?:number};

// During playback keep the metronome's phase. A paused selection instead
// starts with the usual count-in when the player presses Play.
export function rhythmJump(step:number,playback?:RhythmPlayback):RhythmJump{
  return {step,anchor:playback&&!rhythmPosition(playback).counting?playback.current.downbeat:undefined};
}

// One audio clock per uninterrupted play-through. The last note can be judged
// before or after its beat, so its verdict cannot determine the next downbeat.
export function rhythmClock(ctx:AudioContext,volume:number){
  let previous:Round|undefined;
  const clicks=new Set<OscillatorNode>();
  function click(time:number,accent:boolean){
    const tone=scheduleClick(ctx,time,accent,volume);
    clicks.add(tone);
    tone.onended=()=>clicks.delete(tone);
  }
  function startRound(plan:RhythmPlan,first:number,from:number,next?:number,anchor?:number):RhythmPlayback{
    const earliest=ctx.currentTime+.07;
    const countStart=!previous&&anchor===undefined?earliest:undefined;
    if(countStart!==undefined){
      for(let i=0;i<plan.beats;i++)click(countStart+i*plan.beat,i===0);
    }
    // On a mid-bar entry, maintain both the original accent and the note's
    // subdivision. The judge starts at the selected attack, not at beat one.
    const slot=plan.slots[from%plan.perBar];
    const beat=Math.floor(slot/plan.division);
    const entry=previous?.end??(anchor===undefined?earliest+plan.bar:
      anchor+Math.ceil((earliest-anchor)/plan.beat)*plan.beat);
    const downbeat=entry-beat*plan.beat;
    const attack=downbeat+slot*plan.beat/plan.division;
    const beats=Math.ceil((plan.times.length-from)/plan.perBar)*plan.beats;
    const current={plan,first,from,downbeat,attack,countStart,end:downbeat+beats*plan.beat,next};
    // Schedule the next accent in advance, even if recognition is still
    // processing a fast final upstroke. Leave the outgoing bar's clicks alone.
    const lastClick=next===undefined?beats-1:beats;
    for(let i=previous?1:beat;i<=lastClick;i++)click(downbeat+i*plan.beat,i%plan.beats===0);
    const playback={ctx,current,previous};
    previous=current;
    return playback;
  }
  return {startRound,stop(){
    clicks.forEach(node=>node.stop());
    clicks.clear();
  }};
}

// Keep following the outgoing bar through held notes and silent hand motions.
// Only written attacks pulse, including offbeats and compound subdivisions.
export function rhythmPosition({ctx,current,previous}:RhythmPlayback){
  const now=ctx.currentTime;
  const round=previous&&now<current.downbeat?previous:current;
  const {plan,next}=round;
  // If microphone analysis crosses the bar line, keep moving at the last
  // known tempo until the incoming judge supplies the new round's plan.
  const crossing=now>=round.end&&next!==undefined;
  const from=crossing?0:round.from;
  const first=crossing?next:round.first;
  const elapsed=now-(crossing?round.end:round.attack);
  const counting=round.countStart!==undefined&&now<round.countStart+plan.bar;
  const origin=counting?round.countStart!:(crossing?round.end:round.downbeat);
  const slot=Math.floor((now-origin)*plan.division/plan.beat+1e-8);
  if(elapsed<0){
    return {index:first+from,slot:Math.max(-1,slot),counting,fraction:0,pulse:0};
  }
  const time=elapsed+plan.times[from];
  let step=from;
  while(step+1<plan.times.length&&plan.times[step+1]<=time+1e-8)step++;
  const duration=(plan.times[step+1]??(round.end-round.attack+plan.times[round.from]))-plan.times[step];
  const age=Math.max(0,time-plan.times[step]);
  return {
    index:first+step,slot:slot%plan.counts.length,counting:false,
    fraction:Math.min(1,age/duration),pulse:Math.max(0,1-age/Math.min(.14,duration*.72))
  };
}
