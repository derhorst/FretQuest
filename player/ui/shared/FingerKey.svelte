<script lang="ts">
  import {tr} from '../../src/i18n/i18n.ts';
</script>
{#each ['Index finger','Middle finger','Ring finger','Little finger'] as name,i}
  <span class="fingerKey"><b data-finger={i+1}>{i+1}</b> {tr(name)}</span>
{/each}
