import {scheduleClick} from '../audio/count-in.ts';
import type {RhythmPlan} from './rhythm-practice.ts';

type Round={
  plan:RhythmPlan;
  first:number;
  from:number;
  downbeat:number;
  end:number;
  next?:number;
};

export type RhythmPlayback={ctx:AudioContext;current:Round;previous?:Round};

// One audio clock per uninterrupted play-through. The last note can be judged
// before or after its beat, so its verdict cannot determine the next downbeat.
export function rhythmClock(ctx:AudioContext,volume:number){
  let previous:Round|undefined;
  const clicks=new Set<OscillatorNode>();
  function startRound(plan:RhythmPlan,first:number,from:number,next?:number):RhythmPlayback{
    const downbeat=previous?.end??ctx.currentTime+.07+plan.bar;
    const beats=Math.ceil((plan.times.length-from)/plan.perBar)*plan.beats;
    const current={plan,first,from,downbeat,end:downbeat+beats*plan.beat,next};
    // Schedule the next accent in advance, even if recognition is still
    // processing a fast final upstroke. Leave the outgoing bar's clicks alone.
    const lastClick=next===undefined?beats-1:beats;
    for(let i=previous?1:-plan.beats;i<=lastClick;i++){
      const tone=scheduleClick(ctx,downbeat+i*plan.beat,i%plan.beats===0,volume);
      clicks.add(tone);
      tone.onended=()=>clicks.delete(tone);
    }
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
  const elapsed=now-(crossing?round.end:round.downbeat);
  const slot=Math.floor((elapsed+plan.bar)*plan.division/plan.beat+1e-8);
  if(elapsed<0){
    return {index:first+from,slot:Math.max(-1,slot),counting:true,fraction:0,pulse:0};
  }
  const time=elapsed+plan.times[from];
  let step=from;
  while(step+1<plan.times.length&&plan.times[step+1]<=time+1e-8)step++;
  const duration=(plan.times[step+1]??(round.end-round.downbeat+plan.times[round.from]))-plan.times[step];
  const age=Math.max(0,time-plan.times[step]);
  return {
    index:first+step,slot:slot%plan.counts.length,counting:false,
    fraction:Math.min(1,age/duration),pulse:Math.max(0,1-age/Math.min(.14,duration*.72))
  };
}
