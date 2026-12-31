<script lang="ts">
  import {profile,read,ui,safeLink,recommendations,type Activity} from '../../src/progress/profile.ts';
  import {tr} from '../../src/i18n/i18n.ts';
  let {revision}:{revision:number}=$props();
  function snapshot(_revision:number){
    return {...profile(),resume:read<Activity|null>('resume',null),review:recommendations()};
  }
  const data=$derived(snapshot(revision));
</script>
<section class="week">
  <div>
    <strong>{tr('Level ')}{data.level} · {data.xp} XP</strong>
    <div class="meter"><i style:width={(data.xp%500)/5+'%'}></i></div>
    <span>{500-data.xp%500} XP {ui('to level','bis Stufe')} {data.level+1}</span>
  </div>
  <div>
    {#if data.resume && safeLink(data.resume.href)}
      <span>{ui('Continue practicing','Weiterüben')}</span>
      <a href={data.resume.href}>▶ {data.resume.label}</a>
    {:else}
      <span>{ui('Daily bonus','Tagesbonus')}</span>
      <strong>{ui('Earn 10 XP per challenge','10 XP pro Tagesziel')}</strong>
    {/if}
  </div>
  <a href="progress.html">{ui('View progress','Fortschritt ansehen')} →</a>
</section>
{#if data.review.length}
  <section class="review">
    <strong>{ui('Worth another try','Nochmal üben')}</strong>
    {#each data.review as item}
      <a href={item.href}>{item.label} · {item.errors} {ui('mistakes','Fehler')} ↗</a>
    {/each}
  </section>
{/if}
<style>
  section{border-top:1px solid var(--line);padding:20px 0;gap:14px 6%;font-size:14px}
  .week{display:grid;grid-template-columns:1fr 1.15fr auto;align-items:center}
  span{display:block;color:var(--muted);font-size:13px}
  a,strong{display:block;text-decoration:none;overflow-wrap:anywhere;font-weight:650}
  a{color:var(--accent);padding:5px 0}
  a:hover{text-decoration:underline}
  .review{display:flex;flex-wrap:wrap;align-items:center}
  .meter{height:5px;background:var(--line);margin:7px 0}
  i{display:block;background:var(--accent);height:100%}
  @media(max-width:620px){.week{grid-template-columns:1fr 1fr}.week>a{grid-column:span 2}}
</style>
