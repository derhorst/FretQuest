<script lang="ts">
  import {CALIBRATION_BEATS,CALIBRATION_LEAD_IN} from '../../src/audio/calibration.ts';
  import {actions,calibrationText,calibrationDots} from '../../src/playback/practice-state.ts';
</script>
<div id="calibration" hidden={!$calibrationText}>
  <div id="calibrationClicks">
    {#each Array(CALIBRATION_BEATS) as _,i}
      <i class={["click",{lead:i<CALIBRATION_LEAD_IN,passed:i<=$calibrationDots.current,
        tapped:$calibrationDots.tapped.has(i)}]}></i>
    {/each}
  </div>
  <span id="calibrationText">{$calibrationText}</span>
  <button id="calibrationClose" onclick={()=> $actions.cancelMeasuring()}>Close</button>
</div>
