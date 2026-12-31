<script lang="ts">
  import {ui} from '../../src/progress/profile.ts';
  import {parts,partNames,starterLink,type StarterSelection} from '../../src/library/starter-songs.ts';
  let {selection}:{selection:StarterSelection}=$props();
  const song=$derived(selection.song);
</script>

<div class="arrangement">
  <a class="back" href="songs.html#starters">← {ui('Starter Songs','Starter-Songs')}</a>
  <div role="group" aria-label={ui('Guitar part','Gitarrenstimme')}>
    {#each parts as part}
      <a aria-current={part===selection.part?'page':undefined} href={starterLink(song,part)}>{ui(...partNames[part])}</a>
    {/each}
  </div>
  <details>
    <summary>{ui('Playing tip','Spieltipp')}</summary>
    {#if selection.part==='chords'}
      {ui('Strum once at every written chord. Extra strokes between changes are optional.',
        'Schlage jeden notierten Akkord einmal an. Dazwischen kannst du den Rhythmus frei begleiten.')}
    {/if}
    {ui(...song.tip)} {ui('In Audio, mute individual tracks to rehearse with the band.','Unter „Audio“ kannst du einzelne Spuren stummschalten und mit der Band üben.')}
  </details>
</div>

<style>
  .arrangement,.arrangement div{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}
  .arrangement{font-size:13px;margin:0 0 10px}
  .arrangement div{gap:4px}
  a{font-weight:600;color:var(--text);text-decoration:none;padding:6px 9px;border-radius:8px;border:1px solid var(--line);background:var(--panel)}
  a:hover,a[aria-current]{color:var(--good);border-color:var(--good)}
  .back{border:none;background:none;color:var(--accent);padding-inline:0}
  details{color:var(--muted)}
  summary{cursor:pointer;color:var(--accent);padding:4px 0}
  details[open]{flex-basis:100%}
  :global(.immersive) .arrangement{display:none}
  @media(max-width:580px){
    .arrangement{justify-content:space-between}
    .arrangement div{order:1;width:100%}
    div a:not(.back){flex:1 1 auto;padding:7px 4px;text-align:center;font-size:12px}
  }
</style>
