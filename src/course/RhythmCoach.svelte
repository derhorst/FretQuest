<script lang="ts">
  import {onDestroy,untrack} from 'svelte';
  import type {Fretboard,GuitarListener} from 'fretted';
  import {countLabel} from '../audio/count-in.ts';
  import {readLatency} from '../audio/latency.ts';
  import type {TimingMark} from '../notation/score-overlay.ts';
  import {prefs,recognition,ui} from '../progress/profile.ts';
  import {tuningOffer} from '../audio/tuner.ts';
  import {strictMatcher} from '../drills/chord-drill.ts';
  import {courseTarget} from './course-target.ts';
  import {rhythmAttempt,rhythmClock,rhythmPlan,type RhythmVerdict} from './rhythm-practice.ts';
  import HandGuide from './HandGuide.svelte';
  import type {Lesson} from './course.ts';

  let {lesson,bpm,initialBpm,setTempo,board,index,shown,roundIndex,listener,touch,enableTap,active,playingPitch,rewind,hit,miss,mark,practiceSpot=false}:{
    lesson:Lesson;bpm:number;initialBpm:number;setTempo?:(bpm:number)=>void;practiceSpot?:boolean;board:Fretboard;index:number;shown:number;roundIndex:number;
    listener?:GuitarListener;touch:boolean;enableTap:()=>void;active:boolean;playingPitch:boolean;
    rewind:(step:number)=>void;hit:(manual:boolean)=>void;miss:(message:string,advance?:boolean)=>void;
    mark:(step:number,mark:TimingMark)=>void;
  }=$props();
  const plan=$derived(rhythmPlan(lesson,bpm,!!lesson.keepPulse&&!practiceSpot));
  const ready=$derived(touch||!!listener);
  let running=$state(false),counting=$state(true),hidden=$state(document.hidden);
  let slot=$state(-1),retry=$state(0),missedStart=$state(false);
  let tapContext:AudioContext|undefined,tap:(()=>void)|undefined;
  const suspended=$derived(!active||playingPitch||$tuningOffer||hidden);
  const position=$derived(index%plan.perBar);
  const counter=$derived(countLabel(Math.floor(slot/plan.division)+1,plan.beats));
  const prompt=$derived(missedStart?ui('Missed beat 1','Einsatz verpasst'):
    !running?ui('Start on 1','Auf 1 starten'):counting?ui('Count-in','Einzählen'):
    ui('Play on ','Spiele auf ')+plan.labels[position]);
  function editTempo(field:HTMLInputElement){
    if(Number.isFinite(field.valueAsNumber))setTempo?.(field.valueAsNumber);
    field.value=String(initialBpm);
  }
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
    const from=practiceSpot?0:index-position;
    if(index!==from)rewind(from);
    const targets=lesson.steps.map(step=>courseTarget(step,board));
    const matcher=input&&targets.some(t=>t.notes.length>1)?strictMatcher(input):input;
    const attempt=rhythmAttempt(plan,from,targets,matcher,recognition,result=>{
      if(result.type==='hit'){
        hit(!input);
        return;
      }
      if(result.type==='pause'){
        running=false;
        miss(ui('No matching notes this bar. Press Play to rejoin.','Kein passender Ton in diesem Takt. Mit Spielen wieder einsteigen.'));
        rewind(index-position);
        return;
      }
      const why=explain(result,plan.labels[position]);
      if(plan.keepPulse){
        miss(why,result.type!=='extra');
        return;
      }
      // Do not accumulate errors when the player hasn't joined the count yet.
      if(result.type==='missed'&&index===from){
        running=false;
        missedStart=!practiceSpot;
        if(practiceSpot)miss(why);
        return;
      }
      miss(practiceSpot?why:why+' · '+ui('Repeat bar ','Takt wiederholen · ')+(Math.floor(index/plan.perBar)+1));
      rewind(practiceSpot?0:index-position);
      retry++;
    },mark);
    const latency=readLatency()/1000;
    const clock=rhythmClock(ctx,plan,from,delay,(current,lead,time)=>{
      slot=current;
      counting=lead;
      if(!input)attempt.touch(time,false);
    },prefs.clickVolume);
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
<div class={{rhythm:true,practiceSpot}}>
  {#if setTempo}
    <label class="tempoField">
      {running?'BPM':ui('Start BPM','Start-BPM')}
      <input id="rhythmBpm" type="number" inputmode="numeric" min="35" max="120" step="1"
        value={running?bpm:initialBpm} disabled={running||playingPitch}
        onchange={e=>editTempo(e.currentTarget)} onkeydown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
    </label>
  {/if}
  <button class={{pulse:true,primary:!running}} aria-pressed={running} disabled={!ready||playingPitch||(practiceSpot&&!active)}
    aria-label={running?(counting?ui('Stop count-in','Einzählen stoppen')+' · '+counter:'Pause'):ui('Play','Spielen')}
    onclick={toggle}>
    {#if running&&counting}■ {counter}
    {:else if running}Ⅱ Pause
    {:else}▶ {ui('Play','Spielen')}{bpm===initialBpm?'':' · '+bpm}{/if}
  </button>
  <HandGuide {lesson} {plan} {shown} slot={suspended?-1:slot}/>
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
    .rhythm:not(.practiceSpot){position:sticky;top:calc(var(--shell-height) + var(--exercise-nav-height));background:var(--panel);padding:4px 0;z-index:3}
  }
  .tempoField{display:flex;align-items:center;justify-content:space-between;gap:6px;flex:0 0 10.6em;color:var(--muted)}
  .tempoField input{font:inherit;font-weight:650;font-variant-numeric:tabular-nums;width:5em;padding:8px 5px;
    background:var(--panel);color:var(--text);border-radius:5px;border:1px solid var(--line);min-height:40px}
  .pulse{min-width:8em;font-variant-numeric:tabular-nums}
  strong{width:9em;text-align:center}
  .tap{touch-action:manipulation;user-select:none;min-width:120px}
  @container (max-width:740px){
    .tap{order:2;width:100%}
  }
  @container (max-width:620px){
    .pulse{min-width:7em;padding:10px 8px}
    .tempoField{flex-basis:10.4em}
    strong{width:auto;flex:1}
  }
</style>
