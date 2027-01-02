<script lang="ts">
  import {onDestroy,untrack} from 'svelte';
  import type {Frame,Fretboard,GuitarListener} from 'fretted';
  import {countLabel} from '../audio/count-in.ts';
  import {readLatency} from '../audio/latency.ts';
  import type {TimingMark} from '../notation/score-overlay.ts';
  import {prefs,recognition,ui} from '../progress/profile.ts';
  import {tuningOffer} from '../audio/tuner.ts';
  import {strictMatcher} from '../drills/chord-drill.ts';
  import {courseTarget} from './course-target.ts';
  import {rhythmAttempt,rhythmPlan,type RhythmVerdict} from './rhythm-practice.ts';
  import {rhythmClock,rhythmPosition,type RhythmJump,type RhythmPlayback} from './rhythm-clock.ts';
  import HandGuide from './HandGuide.svelte';
  import type {Lesson} from './course.ts';

  let {lesson,bpm,initialBpm,setTempo,board,index,shown,roundIndex,listener,touch,enableTap,active,playingPitch,rewind,hit,miss,mark,practiceSpot=false,
    firstStep=0,hasNext=true,jump,playback=$bindable()}:{
    firstStep?:number;hasNext?:boolean;jump?:RhythmJump;playback?:RhythmPlayback;
    lesson:Lesson;bpm:number;initialBpm:number;setTempo?:(bpm:number)=>void;practiceSpot?:boolean;board:Fretboard;index:number;shown:number;roundIndex:number;
    listener?:GuitarListener;touch:boolean;enableTap:()=>void;active:boolean;playingPitch:boolean;
    rewind:(step:number)=>void;hit:(manual:boolean)=>void;miss:(message:string,advance?:boolean)=>void;
    mark:(step:number,mark:TimingMark)=>void;
  }=$props();
  const plan=$derived(rhythmPlan(lesson,bpm));
  const ready=$derived(touch||!!listener);
  let running=$state(false),counting=$state(true),hidden=$state(document.hidden);
  let slot=$state(-1);
  let tapContext:AudioContext|undefined,tap:(()=>void)|undefined;
  const suspended=$derived(!active||playingPitch||$tuningOffer||hidden);
  const position=$derived(index%plan.perBar);
  const counter=$derived(countLabel(Math.floor(slot/plan.division)+1,plan.beats));
  let consumed:RhythmJump|undefined;
  const entry=$derived(!running&&jump&&jump!==consumed?plan.labels[position]:'1');
  const prompt=$derived(!running?ui('Start on '+entry,'Auf '+entry+' starten'):counting?ui('Count-in','Einzählen'):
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
  function run(clock:ReturnType<typeof rhythmClock>,input:GuitarListener|undefined,pending:Frame[],request?:RhythmJump){
    const from=request?.step??(practiceSpot?0:index-position);
    if(index!==from)rewind(from);
    const next=practiceSpot?0:hasNext?firstStep+lesson.steps.length:undefined;
    const transport=clock.startRound(plan,firstStep,from,next,request?.anchor);
    playback=transport;
    const {ctx,current:{attack}}=transport;
    const targets=lesson.steps.map(step=>courseTarget(step,board));
    const matcher=input&&targets.some(t=>t.notes.length>1)?strictMatcher(input):input;
    const attempt=rhythmAttempt(plan,from,targets,matcher,recognition,result=>{
      if(result.type==='hit')hit(!input);
      else miss(explain(result,plan.labels[position]),result.type!=='extra');
    },mark);
    const latency=readLatency()/1000;
    function update(){
      const position=rhythmPosition(transport);
      slot=position.slot;
      counting=position.counting;
      if(!input)attempt.touch(ctx.currentTime-attack,false);
    }
    update();
    const timer=setInterval(update,20);
    // An onset can finish the last chord's analysis and also be the first
    // attack of the next round. Preserve frames beyond the last note window.
    const deadline=attack+plan.times.at(-1)!-plan.times[from]+plan.window;
    for(const frame of pending.splice(0))attempt.frame(frame,frame.time-attack-latency);
    const unsubscribe=input?.on('frame',frame=>{
      const time=frame.time-latency;
      if(next!==undefined&&time>deadline)pending.push(frame);
      attempt.frame(frame,time-attack);
    });
    tap=()=>attempt.touch(ctx.currentTime-attack,true);
    return ()=>{
      clearInterval(timer);
      unsubscribe?.();
      tap=undefined;
    };
  }
  $effect(()=>{
    if(!running||suspended)return;
    const input=touch?undefined:listener;
    const ctx=touch?tapContext:input?.audioContext;
    if(!ctx){running=false;return;}
    const clock=rhythmClock(ctx,prefs.clickVolume);
    const pending:Frame[]=[];
    const selection=jump;
    $effect(()=>{
      // Even two identical rounds need a fresh judge, but share the clock.
      void roundIndex;
      const request=consumed===selection?undefined:selection;
      consumed=selection;
      return untrack(()=>run(clock,input,pending,request));
    });
    return ()=>{
      clock.stop();
      playback=undefined;
      slot=-1;
      counting=true;
    };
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
