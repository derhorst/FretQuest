<script lang="ts">
  import {actions,exerciseDone,playLabel,playDisabled} from '../src/practice-state.ts';
  import {tr} from '../src/i18n.ts';
  const scales=new URLSearchParams(location.search).has('scales');
</script>
<div class="controls playLine">
  <label>Mode<select id="mode" onchange={e=>$actions?.changeMode(e.currentTarget.value)}><option value="wait">Wait for the right notes</option><option value="tempo">Play in time</option><option value="rank">Play for points</option></select></label>
  <div id="transport" class="controls">
    <label id="speedLabel">Tempo<select id="speed" onchange={e=>$actions?.changeSpeed(Number(e.currentTarget.value))}><option value="0.5">50 %</option><option value="0.6">60 %</option><option value="0.75">75 %</option><option value="0.85">85 %</option><option value="1" selected>100 %</option></select></label>
    <button id="play" class="primary" disabled={$playDisabled} onclick={()=> $actions?.play()}>{$playLabel||tr("Loading sounds…")}</button>
  </div>
  <button id="mic" onclick={()=> $actions?.microphone()} class="primary">Start microphone</button>
  <button id="restart" onclick={()=> $actions?.restart()}>Restart</button>
</div>
<div class="finishButtons" hidden={!$exerciseDone} id="exerciseEnd">
  <button id="repeatExercise" onclick={()=> $actions.repeatExercise()}>Repeat</button><button id="advance" title={scales?tr("Next root note"):tr("My songs")} onclick={()=> $actions.advance()}>Next</button>
</div>
<details class="scalesOnly" id="patternPanel" open><summary>Show or hide scale pattern</summary><div id="scalePattern"></div></details>
