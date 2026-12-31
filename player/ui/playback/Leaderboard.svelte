<script lang="ts">
  import {language,tr} from '../../src/i18n/i18n.ts';
  import {leaderboard} from '../../src/playback/practice-state.ts';
</script>
<section id="ranking">
  <div class="scoreline">
    <strong id="points">{$leaderboard.points} / {$leaderboard.total}{tr(' Points')}</strong>
    <b id="best">{tr('High score ')}{$leaderboard.entries[0]?.points ?? '–'}</b>
    <span id="rankStatus" role="status">{$leaderboard.status}</span>
    <details>
      <summary>Top 10</summary>
      <ol id="leaders">
        {#each $leaderboard.entries as entry}
          <li class={{latest:entry===$leaderboard.latest}}>
            {entry.points}{tr(' Points · ')}{new Date(entry.date).toLocaleDateString(language)}
          </li>
        {:else}
          <li>{tr('No result yet')}</li>
        {/each}
      </ol>
    </details>
  </div>
  <details class="sub"><summary>Scoring</summary>On time +100 · Early or late +50 · Wrong or skipped 0 · Extra −25 · Each chord counts as one target.</details>
</section>
