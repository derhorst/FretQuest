<script lang="ts">
  import {activeStarter,actions,testSignal} from '../../src/playback/practice-state.ts';
  import {tr} from '../../src/i18n/i18n.ts';
  import {ui} from '../../src/progress/profile.ts';
  let settings:HTMLDialogElement;
</script>
<dialog bind:this={settings} id="settings" class="menu" aria-labelledby="settingsTitle">
  <form method="dialog"><button>Done</button></form>
  <h2 id="settingsTitle">{ui("Playback settings","Wiedergabeeinstellungen")}</h2>
  <fieldset><legend>Audio and timing</legend>
      <label class="check"><input id="countIn" onchange={e=>$actions?.countIn(e.currentTarget.checked)} type="checkbox" checked /> Count-in</label>
      <label class="check backing"><input id="metronome" onchange={e=>$actions?.metronome(e.currentTarget.checked)} type="checkbox" /> Metronome</label>
      <label class="check backing"><input id="muteOwn" onchange={()=> $actions?.applyMute()} type="checkbox" /> Mute your track</label>
      {#if $activeStarter}
        {#each [ui('Mute second guitar','Zweite Gitarre stummschalten'),ui('Mute bass','Bass stummschalten'),ui('Mute drums','Schlagzeug stummschalten')] as label,i}
          <label class="check backing"><input type="checkbox" onchange={e=>$actions?.muteBacking(i+1,e.currentTarget.checked)} /> {label}</label>
        {/each}
      {/if}
      <label title="Compensate for input delay. If the average offset stays near +60 ms, enter 60 here.">Latency compensation (ms)<input id="latency" onchange={e=>localStorage.setItem('guitar-detect.latency',e.currentTarget.value)} type="number" min="0" max="500" step="5" value="0" /></label>
      <button onclick={()=>{settings.close();void $actions?.startMeasuring();}} id="measure">Measure latency</button>
      <span class="sub">Use headphones to keep the backing track out of the microphone.</span>
  </fieldset>
  <details class="debug">
    <summary>Debug and test signal</summary>
    <p>Test detection without a guitar. The test signal replaces the microphone and does not count towards your best tempo.</p>
    <button onclick={()=>{settings.close();$actions?.synth();}} id="synth">{$testSignal?tr("Stop test signal"):tr("Use test signal instead of microphone")}</button>
  </details>
  <a class="home" href="./"><span aria-hidden="true">←</span> Main menu</a>
</dialog>
