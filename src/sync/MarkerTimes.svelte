<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import type {Anchor} from './anchors.ts';
  let {anchors}:{anchors:Anchor[]}=$props();
</script>
<div>
  {#each anchors as anchor}
    <span>{ui('Bar','Takt')} {anchor.bar+1} · {anchor.seconds.toFixed(2)} s</span>
  {/each}
</div>
<style>
  div{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr));gap:5px;max-height:160px;overflow:auto;margin-top:8px;font-variant-numeric:tabular-nums}
</style>
