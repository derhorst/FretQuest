<script lang="ts">
  import {SvelteMap} from 'svelte/reactivity';
  import type {TimingMark} from '../notation/score-overlay.ts';
  import type {Fretboard,GuitarListener} from 'fretted';
  import {ui} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {stringName} from '../shared/string-label.ts';
  import GripDiagram from '../shared/GripDiagram.svelte';
  import {courseTarget} from './course-target.ts';
  import {heldGrip,lessonMeter} from './lesson-rhythm.ts';
  import {lessonScore} from './lesson-score.ts';
  import {spotPass,startSpot,type PracticeSpot} from './spot-practice.ts';
  import LessonScore from './LessonScore.svelte';
  import RhythmCoach from './RhythmCoach.svelte';
  import {rhythmJump,type RhythmJump,type RhythmPlayback} from './rhythm-clock.ts';

  let {spot,board,listener,manual=false,repeat}:{
    spot:PracticeSpot;board:Fretboard;listener?:GuitarListener;manual?:boolean;repeat:()=>void;
  }=$props();

  let dialog:HTMLDialogElement;
  let session=$state.raw<ReturnType<typeof startSpot>>();
  let index=$state(0),pass=$state(0),touch=$state(false);
  let playback=$state.raw<RhythmPlayback>();
  let jump=$state.raw<RhythmJump>();
  let cleanPass=true;
  const marks=new SvelteMap<number,TimingMark>();
  let ready=$state(false),failed=$state(false),message=$state('');
  const lesson=$derived(spot.lesson);
  const perBar=$derived(lessonMeter(lesson).perBar);
  const firstBar=$derived(spot.bar?spot.bar+1-Math.ceil(lesson.steps.length/perBar):1);
  const part=$derived(lessonScore(lesson,board,firstBar>1?{barCount:firstBar-1}:undefined));
  const cues=$derived(lesson.steps.map((step,i)=>{
    const task=courseTarget(step,board);
    if(task.notes.length>1)return {label:task.data,shape:task};
    const {string,fret}=task.positions[0];
    const held=heldGrip(lesson,i,perBar)??spot.grip;
    const shape=held?courseTarget(held,board):task;
    const label=stringName(board.openNotes()[string],string,board.strings)
      +' · '+(fret?ui('Fret ','Bund ')+fret:ui('open','leer'));
    return {label,shape,string};
  }));
  const title=$derived.by(()=>{
    if(spot.change)return spot.change.map(s=>courseTarget(s,board).data).join(' → ');
    if(!spot.bar)return cues.map(c=>c.label).join(' → ');
    if(firstBar!==spot.bar)return ui('Bars ','Takte ')+firstBar+'–'+spot.bar;
    return ui('Bar ','Takt ')+spot.bar;
  });
  const slower=$derived(startSpot(spot.bpm).bpm);

  function open(){
    jump=undefined;
    marks.clear();
    ready=failed=false;
    touch=manual||!listener;
    index=pass=0;
    cleanPass=true;
    message='';
    session=startSpot(spot.bpm);
    dialog.showModal();
  }
  function seek(step:number){
    index=step;
    jump=rhythmJump(step,playback);
    cleanPass=step===0;
    message='';
    for(const i of marks.keys())if(i>=step)marks.delete(i);
  }
  function advance(){
    if(!session||session.done)return;
    index++;
    if(index<lesson.steps.length)return;
    index=0;
    pass++;
    if(cleanPass)session=spotPass(session,true);
    cleanPass=true;
  }
  function miss(why:string,move=false){
    if(session?.clean)session=spotPass(session,false);
    cleanPass=false;
    message=why;
    if(move)advance();
  }
</script>

<div class="offer">
  <div>
    <strong>{title}</strong>
    <span>{spot.errors} {ui('mistakes','Fehler')} · {slower} → {spot.bpm} BPM</span>
  </div>
  <button onclick={open}>{ui('Practice this part','Diese Stelle üben')}</button>
</div>

<dialog bind:this={dialog} onclose={()=>session=undefined} aria-labelledby="spotTitle">
  {#if session}
    <div class="top">
      <h2 id="spotTitle">{title}</h2>
      <button onclick={()=>dialog.close()}>← {ui('Back to results','Zurück zum Ergebnis')}</button>
    </div>
    {#if session.done}
      <p class="success" role="status">✓ {ui('Two clean passes at ','Zweimal fehlerfrei bei ')}{session.target} BPM</p>
      <button class="primary" onclick={()=>{dialog.close();repeat();}}>{ui('Repeat full exercise','Ganze Übung wiederholen')}</button>
    {:else}
      <div class="stages" role="status">
        {#each [slower,session.target] as speed}
          <div class={{current:speed===session.bpm,complete:speed<session.bpm}}>
            <strong>{speed} BPM</strong>
            <span>{speed<session.bpm?'✓ 2':speed===session.bpm?session.clean:0} / 2</span>
          </div>
        {/each}
      </div>
      <p>{ui('Play the whole passage twice in a row without mistakes at each tempo.','Spiele die ganze Stelle bei jedem Tempo zweimal hintereinander fehlerfrei.')}
        {#if touch}{ui('Tapping checks timing only.','Beim Tippen zählt nur das Timing.')}{/if}
      </p>
      <RhythmCoach {lesson} bpm={session.bpm} initialBpm={session.bpm} {board} {index} shown={index}
        roundIndex={pass} {listener} {touch} {jump} enableTap={()=>touch=true} practiceSpot bind:playback
        active={ready||failed||!part} playingPitch={false} rewind={i=>{index=i;cleanPass=true;}}
        hit={()=>{message='';advance();}} {miss} mark={(i,value)=>marks.set(i,value)}/>
      <div class={{notice:true,error:!!message}} role="status">
        {message||(!ready&&!failed&&part?ui('Loading score…','Partitur wird geladen …'):
          ui('Step ','Schritt ')+(index+1)+' / '+cues.length)}
      </div>
      <div class="cueGrid">
        {#each [cues[index],cues[index+1]] as cue,i}
          <div class={{cueCard:true,current:!i}}>
            <span class="cueLabel">{i?tr('Up next'):tr('Play now')}</span>
            {#if cue}
              <strong>{cue.label}</strong>
              <GripDiagram {board} id={'spotGrip'+i} name={cue.shape.data} positions={cue.shape.positions} activeString={cue.string}/>
            {:else}–{/if}
          </div>
        {/each}
      </div>
      {#if part&&!failed}
        <LessonScore {part} {index} {marks} {playback} {seek} bind:ready follow={false} failed={()=>failed=true}/>
      {/if}
    {/if}
  {/if}
</dialog>

<style>
  .offer,.top,.stages,.stages>div{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .offer{max-width:560px;margin:12px auto;padding:14px 18px;background:var(--tint);border:1px solid var(--line);border-radius:var(--radius);text-align:left}
  .offer span{display:block;color:var(--muted);font-size:14px;margin-top:3px}
  .offer button{color:var(--accent);border-color:currentColor}
  dialog{container-type:inline-size;width:min(760px,95vw);max-width:95vw;max-height:92dvh;background:var(--panel);
    padding:clamp(12px,3vw,24px);color:var(--text);border:1px solid var(--line);border-radius:var(--radius);overscroll-behavior:contain}
  dialog::backdrop{background:#100f0ecc;backdrop-filter:blur(4px)}
  h2{margin:0;font:650 clamp(20px,3vw,25px)/1.2 var(--serif);flex:1 1 200px}
  p{color:var(--muted);font-size:14px;margin:8px 0 12px}
  .stages{margin-top:16px;font-variant-numeric:tabular-nums}
  .stages>div{flex:1;background:var(--bg);color:var(--muted);border-radius:6px;border:1px solid var(--line);padding:8px 10px}
  .stages .current{color:var(--text);background:var(--tint);border-color:var(--accent)}
  .stages .complete,.success{color:var(--good)}
  .success{font-size:19px;margin:24px 0}
  .cueGrid{margin-bottom:10px}
  .cueCard strong{display:block;margin:4px 0;overflow-wrap:anywhere}
  .cueCard :global(svg){display:block;width:100%;height:clamp(85px,17vh,150px);fill:var(--text);font-size:16px;font-weight:650;text-anchor:middle;dominant-baseline:central}
  .notice{font-size:14px;font-weight:650;margin-bottom:8px;color:var(--muted)}
  .error{color:var(--bad)}
  @container(max-width:420px){.stages>div{font-size:14px;padding:8px}.cueCard strong{font-size:14px}}
</style>
