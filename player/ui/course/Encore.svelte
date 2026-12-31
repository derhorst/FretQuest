<script lang="ts">
  import {ui} from '../../src/progress/profile.ts';
  import {encore,starterLink,partNames} from '../../src/library/starter-songs.ts';
  let {level}:{level:number}=$props();
  const pick=$derived(encore(level));
</script>
<a class="encore" href={starterLink(pick.song,pick.part)}>
  <small>♫ {ui('Optional level song','Optionaler Level-Song')}</small>
  <strong>{pick.song.title}</strong>
  <span>{ui(...partNames[pick.part])} · {pick.song.tempo} BPM →</span>
</a>
<style>
  .encore{display:flex;align-items:center;flex-wrap:wrap;gap:4px 14px;padding:13px 15px;margin-top:12px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--text);text-decoration:none}
  .encore:hover{border-color:var(--good)}
  small{color:var(--accent);font-weight:bold}
  span{color:var(--good);margin-left:auto;font-size:13px}
</style>
