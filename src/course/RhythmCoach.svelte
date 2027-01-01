<script lang="ts">
  import {onDestroy,untrack} from 'svelte';
  import type {Fretboard,GuitarListener} from 'fretted';
  import {recognition,ui} from '../progress/profile.ts';
  import {tuningOffer} from '../audio/tuner.ts';
  import {strictMatcher} from '../drills/chord-drill.ts';
  import {courseTarget} from './course-target.ts';
  import {rhythmAttempt,rhythmClock,rhythmPlan,type RhythmVerdict} from './rhythm-practice.ts';
  import type {Lesson} from './course.ts';

  let {lesson,bpm,board,index,roundIndex,listener,touch,enableTap,active,playingPitch,rewind,hit,miss}:{
    lesson:Lesson;bpm:number;board:Fretboard;index:number;roundIndex:number;
    listener?:GuitarListener;touch:boolean;enableTap:()=>void;active:boolean;playingPitch:boolean;
    rewind:(step:number)=>void;hit:(manual:boolean)=>void;miss:(message:string)=>void;
  }=$props();
  const plan=$derived(rhythmPlan(lesson,bpm));
  const ready=$derived(touch||!!listener);
  let running=$state(false),counting=$state(true),hidden=$state(document.hidden);
  let slot=$state(-1),retry=$state(0),missedStart=$state(false);
  let tapContext:AudioContext|undefined,tap:(()=>void)|undefined;
  const suspended=$derived(!active||playingPitch||$tuningOffer||hidden);
  const position=$derived(index%plan.perBar);
  const prompt=$derived(missedStart?ui('Missed beat 1','Einsatz verpasst'):
    !running?ui('Start on 1','Auf 1 starten'):counting?ui('Count-in','Einzählen'):
    ui('Play on ','Spiele auf ')+plan.labels[position]);
  function toggle(){
    if(running){running=false;return;}
    if(touch){
      tapContext??=new AudioContext();
      void tapContext.resume();
    }else void listener?.audioContext?.resume();
    missedStart=false;
    retry=0;
    running=true;
  }
  function explain(result:RhythmVerdict,beat:string){
    switch(result.type){
      case 'early':return result.ms+ui(' ms early',' ms zu früh');
      case 'late':return result.ms+ui(' ms late',' ms zu spät');
      case 'extra':return ui('Extra attack','Zusätzlicher Anschlag');
      case 'wrong':return ui('Check your notes','Prüfe die Töne');
      default:return ui('Missed beat ','Zählzeit verpasst · ')+beat;
    }
  }
  function run(ctx:AudioContext,input:GuitarListener|undefined,delay:number){
    const from=index-position;
    if(index!==from)rewind(from);
    const targets=lesson.steps.map(step=>courseTarget(step,board));
    const matcher=input&&targets.some(t=>t.notes.length>1)?strictMatcher(input):input;
    const attempt=rhythmAttempt(plan,from,targets,matcher,recognition,result=>{
      if(result.type==='hit'){
        hit(!input);
        return;
      }
      const why=explain(result,plan.labels[position]);
      // Do not accumulate errors when the player hasn't joined the count yet.
      if(result.type==='missed'&&index===from){
        running=false;
        missedStart=true;
        return;
      }
      miss(why+' · '+ui('Repeat bar ','Takt wiederholen · ')+(Math.floor(index/plan.perBar)+1));
      rewind(index-position);
      retry++;
    });
    let latency=0;
    try{latency=(Number(localStorage.getItem('guitar-detect.latency'))||0)/1000;}catch{}
    const clock=rhythmClock(ctx,plan,from,delay,(current,lead,time)=>{
      slot=current;
      counting=lead;
      if(!input)attempt.touch(time,false);
    });
    const unsubscribe=input?.on('frame',frame=>attempt.frame(frame,frame.time-clock.downbeat-latency));
    tap=()=>attempt.touch(ctx.currentTime-clock.downbeat,true);
    return ()=>{
      clock.stop();
      unsubscribe?.();
      tap=undefined;
      slot=-1;
      counting=true;
    };
  }
  $effect(()=>{
    if(!running||suspended)return;
    const input=touch?undefined:listener;
    const ctx=touch?tapContext:input?.audioContext;
    if(!ctx){running=false;return;}
    // New rounds can reuse the same lesson object. Advancing a single note
    // must not restart the clock, but a new round, tempo or retry must.
    const beat=plan.beat;
    const delay=roundIndex+retry>0?beat:.07;
    return untrack(()=>run(ctx,input,delay));
  });
  onDestroy(()=>{void tapContext?.close();});
</script>

<svelte:document onvisibilitychange={()=>hidden=document.hidden}/>
<div class="rhythm">
  <button class={{pulse:true,primary:!running}} aria-pressed={running} disabled={!ready||playingPitch} onclick={toggle}>
    {running?'Ⅱ Pause':ui('▶ Start count-in','▶ Einzählen')} · {bpm} BPM
  </button>
  <div class="beats" aria-label={ui('Beat','Zählzeit')}>
    {#each plan.counts as count,i}
      <span class={{now:slot===i,weak:i%plan.division!==0,play:plan.slots.includes(i)}}>{count}</span>
    {/each}
  </div>
  {#if !ready&&!playingPitch}
    <button onclick={enableTap}>{ui('Tap without mic','Ohne Mikro tippen')}</button>
  {:else}
    <strong>{playingPitch?ui('Example','Beispiel'):prompt}</strong>
  {/if}
  {#if touch}
    <button class="tap" disabled={!running||suspended} onclick={()=>tap?.()}>{ui('Tap rhythm','Rhythmus tippen')}</button>
  {/if}
</div>

<style>
  .rhythm{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:6px 0 10px;font-size:14px}
  @media(min-height:560px){
    .rhythm{position:sticky;top:var(--shell-height,0);background:var(--panel);padding:4px 0;z-index:3}
  }
  .pulse{min-width:13em}
  .beats{display:flex;flex:1 1 200px;gap:3px;max-width:330px;font-variant-numeric:tabular-nums}
  .beats span{flex:1;border:1px solid var(--line);border-radius:4px;text-align:center;line-height:30px;color:var(--muted)}
  .beats .play{font-weight:750;color:var(--text);border-bottom:3px solid var(--accent)}
  .beats .weak{font-size:12px;border-top-style:dashed}
  .beats .now{color:var(--black);background:var(--brass);border-color:var(--brass)}
  strong{width:9em;text-align:center}
  .tap{touch-action:manipulation;user-select:none;min-width:120px}
  @media(max-width:620px){
    .beats{order:1;flex-basis:100%;max-width:none}
    .pulse{min-width:0;padding:10px 8px}
    .tap{order:2;width:100%}
    strong{width:auto;flex:1}
  }
</style>
