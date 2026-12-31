<script lang="ts">
  import Sections from './Sections.svelte';
  import MicButton from '../shared/MicButton.svelte';
  import MicPrompt from '../shared/MicPrompt.svelte';
  import Result from '../shared/Result.svelte';
  import {loopRange,performanceResult,playerView} from '../../src/playback/practice-state.ts';
  import {ui} from '../../src/progress/profile.ts';
  import {actions,exerciseDone,playLabel,playDisabled,testSignal} from '../../src/playback/practice-state.ts';
  import {tr} from '../../src/i18n/i18n.ts';
  const scales=new URLSearchParams(location.search).has('scales');
</script>
<div class="controls playLine">
  <label>Mode<select id="mode" onchange={e=>$actions?.changeMode(e.currentTarget.value)}><option value="wait">Wait for the right notes</option><option value="tempo">Play in time</option><option value="rank">Play for points</option></select></label>
  <div id="transport" class="controls">
    <label id="speedLabel">Tempo<select id="speed" onchange={e=>$actions?.changeSpeed(Number(e.currentTarget.value))}><option value="0.5">50 %</option><option value="0.6">60 %</option><option value="0.75">75 %</option><option value="0.85">85 %</option><option value="1" selected>100 %</option></select></label>
    <button id="play" class="primary" disabled={$playDisabled} onclick={()=> $actions?.play()}>{$playLabel||tr("Loading sounds…")}</button>
  </div>
  <MicButton toggle={()=> $actions?.microphone()} disabled={!$actions}/>
  <button id="restart" onclick={()=> $actions?.restart()}>Restart</button>
</div>
 {#if $actions&&!$testSignal&&!$exerciseDone&&$playerView!=='edit'}<MicPrompt/>{/if}
 {#if !scales&&$playerView==='practice'}
  <Sections/>
  <div class="loopTools">
    <small>{ui('Mark A and B during playback to repeat a section.','Setze A und B beim Abspielen, um den Abschnitt zu wiederholen.')}</small>
    <button onclick={()=> $actions.markLoop('a')}>A · {$loopRange.a?.toFixed(1)??ui('Start','Start')}</button>
    <button onclick={()=> $actions.markLoop('b')}>B · {$loopRange.b?.toFixed(1)??ui('End','Ende')}</button>
    <button disabled={$loopRange.a===undefined} onclick={()=> $loopRange={}}>{ui('Clear loop','Schleife löschen')}</button>
    <button onclick={()=> $actions.reviewMistake()}>{ui('Review mistake','Fehler üben')}</button>
  </div>
 {/if}
 {#if $exerciseDone&&$performanceResult}<Result {...$performanceResult}/>{/if}
<div class="finishButtons"  hidden={!$exerciseDone} id="exerciseEnd">
  <button id="repeatExercise" onclick={()=> $actions.repeatExercise()}>Repeat</button><button id="advance" title={scales?tr("Next root note"):tr("My songs")} onclick={()=> $actions.advance()}>Next</button>
</div>
<details class="scalesOnly" id="patternPanel" open><summary>Show or hide scale pattern</summary><div id="scalePattern"></div></details>
