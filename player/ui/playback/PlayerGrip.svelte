<script lang="ts">
  import FingerKey from '../shared/FingerKey.svelte';
</script>
<dialog class="menu" id="grip" aria-labelledby="gripTitle">
  <form method="dialog"><button>Close</button></form>
  <h2 id="gripTitle">Chord diagram</h2>
  <svg id="gripDiagram" role="img" aria-label="Chord diagram" aria-describedby="gripNotes"></svg>
  <div id="fingerLegend"><FingerKey /></div>
  <p id="gripNotes"></p>
  <strong id="gripInfo"></strong>
</dialog>
