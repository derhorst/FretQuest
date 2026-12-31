<script lang="ts">
  import {tr} from '../src/i18n.ts';
  import {recordingInfo,detectedMeter,hasLocalRecording,syncVisible} from '../src/recording-controls.ts';
  let {toggle}:{toggle:()=>void}=$props();
</script>

<div id="audioInfo" role="status">{$recordingInfo}</div>
{#if $detectedMeter}
  <span class="meter">{tr('Estimated meter')} <strong>{$detectedMeter}</strong></span>
{/if}
<button id="toggleSync" aria-controls="syncPanel" aria-expanded={$syncVisible}
  hidden={!$hasLocalRecording} onclick={toggle}>
  {$syncVisible?tr('Hide sync'):tr('Show sync')}
</button>

<style>
  .meter {font-size:.85rem;color:var(--good);white-space:nowrap}
  .meter strong {font-variant-numeric:tabular-nums}
</style>
