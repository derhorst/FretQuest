<script lang="ts">
  import {tr} from '../../src/i18n/i18n.ts';
  import {recordingStatus,recordingTime,listenLabel,listenDisabled,cursorLead} from '../../src/sync/recording-controls.ts';
  let {play,detach,saveLead}:{play:()=>void;detach:()=>void;saveLead:(n:number)=>void}=$props();
</script>

<strong>{tr('Recording')}</strong><span id="audioTime">{$recordingTime}</span>
<button id="listen" class="primary" disabled={$listenDisabled} onclick={play}>{$listenLabel}</button>
<label title={tr('Positive values show notes earlier. Only the display shifts.')}>{tr('Playhead')}
  <input id="cursorOffset" type="range" min="-250" max="250" step="10" bind:value={$cursorLead}
    aria-valuetext={Math.abs($cursorLead)+tr(' Milliseconds ')+tr($cursorLead<0?'later':'earlier')}
    onchange={()=>saveLead($cursorLead)}>
  <output id="cursorValue" for="cursorOffset">{$cursorLead>0?'+':''}{$cursorLead} ms</output>
</label>
<span id="syncStatus" role="status" class="sub">{$recordingStatus}</span>
<button id="detach" onclick={detach}>{tr('Back to MIDI')}</button>
