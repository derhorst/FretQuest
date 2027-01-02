<script lang="ts">
  import StarterToolbar from '../library/StarterToolbar.svelte';
  import RecordingSummary from '../sync/RecordingSummary.svelte';
  import {activeStarter,scoreDetails,startup,tuningLabel} from './practice-state.ts';
  const scales=new URLSearchParams(location.search).has('scales');
</script>
{#if $activeStarter}<StarterToolbar selection={$activeStarter}/>{/if}
<div class="sub" style:visibility={$startup?'hidden':undefined} style:margin-bottom="8px">
  <span id="tuning">{$tuningLabel}</span> <RecordingSummary />
  <span class="jumpHint"> · Click a note to jump to it.</span>
  <span class="legend"><i class="mark onTime"></i> on time <i class="mark early"></i> early <i class="mark late"></i> late <i class="mark wrong"></i> Wrong <i class="mark missed"></i> skipped</span>
</div>
<div id="barTools" hidden>
  <button id="editBars" aria-pressed="false">Edit bars</button>
  <span class="sub" id="barHelp" hidden>Click to jump. Drag left or right to adjust timing. Arrow keys move by 10 ms, Shift by 1 ms. Changes save automatically.</span>
</div>
<div class="sheet">
  {#if !scales && ($scoreDetails.title || $scoreDetails.artist)}
    <div class="scoreHeading" translate="no">
      <h1 id="title">{$scoreDetails.title || $scoreDetails.artist}</h1>
      {#if $scoreDetails.title && $scoreDetails.artist}<p>{$scoreDetails.artist}</p>{/if}
    </div>
  {/if}
  <div id="wrap">
    <div id="score"></div>
    <div id="cursor" class="scoreCursor" aria-hidden="true" hidden></div>
    <div id="marks" class="scoreMarks"></div>
    <div id="barMarkers" hidden></div>
  </div>
  <div id="startup" role="status">{$startup}</div>
</div>

<style>
  .scoreHeading {
    padding:clamp(12px,2vw,24px) 16px 0;
    color:#211f1c;text-align:center;overflow-wrap:anywhere;
  }
  h1 {margin:0;font:700 clamp(22px,3vw,32px)/1.15 var(--serif);text-wrap:balance}
  p {margin:4px 0 0;font:italic 16px/1.3 var(--serif);color:#514a40}
  .sheet:has(#startup:not(:empty)),:global(body:not(.scales)) .sheet {min-height:clamp(110px,26dvh,230px)}
  #startup:not(:empty) {
    position:absolute;inset:0;padding:clamp(24px,10dvh,90px) 20px 12px;
    background:white;color:#554b3c;text-align:center;overflow-wrap:anywhere;
  }
  @media(max-height:500px){
    .scoreHeading {padding-top:8px}
    h1 {font-size:20px}
    p {font-size:14px;margin-top:1px}
  }
</style>
