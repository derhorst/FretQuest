<script lang="ts">
  import {profile,read,ui,safeLink,recommendations,type Activity} from '../src/profile.ts';
  import {language,tr} from '../src/i18n.ts';
  let {revision}:{revision:number}=$props();
  function snapshot(_revision:number){
    return {...profile(),resume:read<Activity|null>('resume',null),review:recommendations()};
  }
  const data=$derived(snapshot(revision));
  const weekday=(i:number)=>{
    const date=new Date();
    date.setDate(date.getDate()+i-6);
    return date.toLocaleDateString(language,{weekday:'short'});
  };
</script>
<section class="week">
  <div>
    <strong>{tr('Level ')}{data.level} · {data.xp} XP</strong>
    <div class="meter"><i style:width={(data.xp%500)/5+'%'}></i></div>
    <span>{500-data.xp%500} XP {ui('to level','bis Stufe')} {data.level+1}</span>
  </div>
  <div>
    <strong>{ui('Last 7 days','Letzte 7 Tage')} · {Math.round(data.week.reduce((sum,d)=>sum+d.ms,0)/6000)/10} min</strong>
    <div class="days">{#each data.week as d,i}
      <div title={Math.round(d.ms/1000)+' s · '+d.hits+' '+ui('hits','Treffer')}>
        <i style:height={Math.max(3,30*d.ms/Math.max(1,...data.week.map(v=>v.ms)))+'px'} class={{done:d.hits>0}}></i>{weekday(i)}
      </div>
    {/each}</div>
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
  section{margin-top:16px;background:var(--panel);border-radius:18px;border:1px solid var(--line);padding:16px 20px;gap:24px}
  .week{display:grid;grid-template-columns:1fr 1.15fr 1.2fr;align-items:center}
  .week>div{min-width:0}
  span,.days{display:block;color:var(--muted);font-size:12px}
  a,strong{display:block;text-decoration:none;overflow-wrap:anywhere;font-weight:bold}
  a{color:var(--good);padding:5px 0}
  a:hover{text-decoration:underline}
  .review{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;font-size:14px}
  .days{display:flex;align-items:end;justify-content:space-between;margin-top:6px;text-align:center}
  .meter{height:6px;border-radius:5px;background:#393957;margin:10px 0}
  i{display:block;background:var(--accent);height:100%;border-radius:5px}
  .days i{width:14px;background:#444661;margin:0 auto 3px}
  .days .done{background:var(--good)}
  @media(max-width:720px){.week{grid-template-columns:1fr;gap:12px}.week>div:last-child{grid-row:1}}
</style>
