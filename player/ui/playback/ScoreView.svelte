<script lang="ts">
  import StarterToolbar from '../library/StarterToolbar.svelte';
  import {activeStarter,scoreName,tuningLabel} from '../../src/playback/practice-state.ts';
</script>
{#if $activeStarter}<StarterToolbar selection={$activeStarter}/>{/if}
<div class="sub" style="margin-bottom: 8px"><strong id="title">{$scoreName}</strong> · <span id="tuning">{$tuningLabel}</span><span class="jumpHint"> · Click a note to jump to it.</span> <span class="legend"><i class="mark onTime"></i> on time <i class="mark early"></i> early <i class="mark late"></i> late <i class="mark wrong"></i> Wrong <i class="mark missed"></i> skipped</span></div>
<div id="barTools" hidden>
  <button id="editBars" aria-pressed="false">Edit bars</button>
  <span class="sub" id="barHelp" hidden>Click to jump. Drag left or right to adjust timing. Arrow keys move by 10 ms, Shift by 1 ms. Changes save automatically.</span>
</div>
<div class="sheet">
  <div id="wrap">
    <div id="score"></div>
    <div id="cursor" hidden></div>
    <div id="marks"></div>
    <div id="barMarkers" hidden></div>
  </div>
</div>
