<script lang="ts">
  import {actions,barHistory} from './practice-state.ts';
  import {ui} from '../progress/profile.ts';
  import type {Report} from './song-analysis.ts';
  import {parsePairs} from '../drills/chord-round.ts';
  let {report}:{report:Report}=$props();
  const counts=$derived(report.counts);
  const number=(n:number)=>$barHistory[n]?.number??'–';
</script>

<section class="analysis">
  <h3>{ui('Last pass','Letzter Durchgang')}</h3>
  <div class="numbers">
    <strong>{counts.onTime}/{report.total} {ui('clean','sauber')}</strong>
    {#if counts.early}<span>{counts.early} {ui('early','zu früh')} · Ø {report.earlyMs} ms</span>{/if}
    {#if counts.late}<span>{counts.late} {ui('late','zu spät')} · Ø {report.lateMs} ms</span>{/if}
    {#if counts.wrong}<span>{counts.wrong} {ui('wrong','falsch')}</span>{/if}
    {#if counts.missed}<span>{counts.missed} {ui('missed','ausgelassen')}</span>{/if}
    {#if report.extras}<span>{report.extras} {ui('extra','zusätzlich')}</span>{/if}
  </div>
  {#each report.changes as c}
    {let pair=$derived(c.from+','+c.to)}
    <div class="line">
      <strong translate="no">{c.from} → {c.to}</strong>
      <span>{c.errors}/{c.total} {ui('with errors','mit Fehlern')}</span>
      {#if c.late}<span>{c.late}× {ui('late','zu spät')} · Ø {c.lateMs} ms</span>{/if}
      {#if c.early}<span>{c.early}× {ui('early','zu früh')} · Ø {c.earlyMs} ms</span>{/if}
      {#if parsePairs(pair).length}
        <a href={'chords.html?rounds='+encodeURIComponent(pair)}>{ui('Practice change','Wechsel üben')} →</a>
      {/if}
    </div>
  {/each}
  {#each report.passages as passage}
    <div class="line">
      <strong>{passage.end===passage.start+1?ui('Bar','Takt'):ui('Bars','Takte')} {number(passage.start)}{passage.end>passage.start+1?'–'+number(passage.end-1):''}</strong>
      <span>{passage.errors} {ui(passage.errors===1?'error':'errors','Fehler')}</span>
      <button onclick={()=> $actions.reviewPassage(passage)}>{ui('Repeat passage','Passage wiederholen')} →</button>
    </div>
  {/each}
</section>

<style>
  .analysis{padding:16px 20px;margin-block:14px;background:var(--panel);border:1px solid var(--line);border-radius:8px;font-size:14px}
  h3{margin:0 0 8px;font:650 21px var(--serif)}
  .numbers,.line{display:flex;gap:6px 15px;align-items:center;flex-wrap:wrap}
  .numbers strong{color:var(--good)}
  .line{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
  span{color:var(--muted)}
  a,button{margin-left:auto;font-weight:600;color:var(--accent)}
  a{padding:8px 0}
</style>
