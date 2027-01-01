<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {setlistHome} from '../progress/setlist.ts';
  import {setlistAction} from '../shell/setlist-action.ts';
</script>

{#if $setlistAction?.offerReturn}
  <div class="setlistReturn">
    <a href={setlistHome}>← {ui('Back to setlist','Zurück zur Setlist')}</a>
  </div>
{/if}

<style>
  .setlistReturn{flex-basis:100%;text-align:center}
  a{display:inline-block;padding:6px;color:var(--accent);font-size:14px;text-underline-offset:3px}
</style>
