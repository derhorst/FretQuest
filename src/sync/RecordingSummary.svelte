<script lang="ts">
  import {tr} from '../i18n/i18n.ts';
  import {recordingInfo,recordingDuration,detectedMeter} from './recording-controls.ts';
  const seconds=$derived(Math.floor($recordingDuration));
</script>

{#if $recordingInfo}
  · <span role="status">{$recordingInfo}</span>
{:else if $recordingDuration > 0}
  · <time datetime={'PT'+seconds+'S'}>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</time>
{/if}
{#if $detectedMeter}
  · <span class="meter">{tr('Estimated meter')} <strong>{$detectedMeter}</strong></span>
{/if}

<style>
  .meter {color:var(--good);white-space:nowrap}
</style>
