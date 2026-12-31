<script lang="ts">
  import {tr} from '../../src/i18n/i18n.ts';
  import {recordingInfo,detectedMeter} from '../../src/sync/recording-controls.ts';
</script>

<div id="audioInfo" role="status">{$recordingInfo}</div>
{#if $detectedMeter}
  <span class="meter">{tr('Estimated meter')} <strong>{$detectedMeter}</strong></span>
{/if}

<style>
  .meter {font-size:.85rem;color:var(--good);white-space:nowrap}
  .meter strong {font-variant-numeric:tabular-nums}
</style>
