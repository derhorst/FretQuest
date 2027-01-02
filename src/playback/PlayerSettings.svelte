<script lang="ts">
  import {activeStarter,actions,testSignal} from './practice-state.ts';
  import {tr} from '../i18n/i18n.ts';
  import {ui} from '../progress/profile.ts';
  import LatencySetup from '../shell/LatencySetup.svelte';
  import {latencyMs,saveLatency} from '../audio/latency.ts';
  let settings=$state<HTMLDialogElement>(null!);
</script>
<dialog bind:this={settings} id="settings" class="menu" aria-labelledby="settingsTitle">
  <form method="dialog"><button>Done</button></form>
  <h2 id="settingsTitle">{ui("Playback settings","Wiedergabeeinstellungen")}</h2>
  <fieldset><legend>Audio and timing</legend>
      <label class="check"><input id="countIn" type="checkbox" checked /> Count-in</label>
      <label class="check backing"><input id="metronome" onchange={e=>$actions?.metronome(e.currentTarget.checked)} type="checkbox" /> Metronome</label>
      <label class="check backing"><input id="muteOwn" onchange={()=> $actions?.applyMute()} type="checkbox" /> Mute your track</label>
      {#if $activeStarter}
        {#each [ui('Mute second guitar','Zweite Gitarre stummschalten'),ui('Mute bass','Bass stummschalten'),ui('Mute drums','Schlagzeug stummschalten')] as label,i}
          <label class="check backing"><input type="checkbox" onchange={e=>$actions?.muteBacking(i+1,e.currentTarget.checked)} /> {label}</label>
        {/each}
      {/if}
      <label title="Compensate for input delay. If the average offset stays near +60 ms, enter 60 here.">Latency compensation (ms)<input id="latency" onchange={e=>{if(e.currentTarget.validity.valid)saveLatency(Number(e.currentTarget.value));}} type="number" min="0" max="500" value={$latencyMs} /></label>
      <LatencySetup dialog={settings} debug={$testSignal} testInput={()=> $actions?.testInput()}/>
      <span class="sub">Use headphones to keep the backing track out of the microphone.</span>
  </fieldset>
  <details class="debug">
    <summary>Debug and test signal</summary>
    <p>Test detection without a guitar. The test signal replaces the microphone and does not count towards your best tempo.</p>
    <button onclick={()=>{settings.close();$actions?.synth();}} id="synth">{$testSignal?tr("Stop test signal"):tr("Use test signal instead of microphone")}</button>
  </details>
  <a class="home" href="./"><span aria-hidden="true">←</span> Main menu</a>
</dialog>
