<script lang="ts">
  import {day as dailyGoals,changed,ui} from '../src/profile.ts';
  import Week from './Week.svelte';
  let revision=$state(0);
  import {onMount} from 'svelte';
  import {tr} from '../src/i18n.ts';
  import {course,stars,type Progress} from '../src/course.ts';
  import {ordered,grades} from '../src/lesson-map.ts';
  import {initRecords,records} from '../src/shared.ts';
  import Midnight from './Midnight.svelte';

  let today=$state(dailyGoals());
  let progress=$state.raw<Progress>({});
  function refresh(){
    today=dailyGoals();revision++;changed.update(n=>n+1);
    try {
      progress=Object.fromEntries(course.map(l=>[l.id,Number(records.getItem('guitar-detect.learn.v1.'+l.id))&7]));
    } catch { /* The menu also works without storage. */ }
  }
  onMount(()=>{
    void initRecords().then(refresh);
    window.addEventListener('pageshow',refresh);
    const timer=setInterval(()=>{today=dailyGoals();},60000);
    window.addEventListener('storage',refresh);
    return ()=>{
      clearInterval(timer);
      window.removeEventListener('storage',refresh);
      window.removeEventListener('pageshow',refresh);
    };
  });
  const next=$derived(ordered.find(l=>!progress[l.id])??course.find(l=>progress[l.id]!==7)??course[0]);
  const level=$derived(grades.findIndex(g=>g.lessons.includes(next))+1);
  const completed=$derived(course.filter(l=>progress[l.id]).length);
  const groups=$derived([
    {name:tr('Hit 20 notes'),pattern:/^(scale|major|bridge)/,value:today.hits,max:20,
      icon:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12'},
    {name:tr('Finish two drills'),pattern:/^(chord|open|caged)/,value:today.drills,max:2,
      icon:'M14 2L4 14H11L10 22 20 9H13Z'},
    {name:tr('Perfect round'),pattern:/^ear/,value:today.perfect,max:1,
      icon:'M12 2Q13 8 8 11L7 7Q0 18 12 22Q26 18 12 2Z'}
  ]);
</script>

<svelte:head><title>{tr('FretQuest · Home')}</title></svelte:head>
<main>
<section class="hero">
  <Midnight />
  <strong class="eyebrow">{tr('★ Guided course')} · {tr('Level ')}{level}</strong>
  <h1>{next.title}</h1>
  <p>{grades[level-1].title} · {completed} / {course.length} {tr('lessons')}</p>
  <a class="play" href={'learn.html?lesson='+encodeURIComponent(next.id)}>▶ {completed?tr('Next'):tr('Get started')}</a>
  <a class="path" href="learn.html">{tr('Learn guitar →')}</a>
</section>
<div class="daily">
  <h2>{tr('Today’s challenges')}</h2>
  <small>{groups.filter(g=>g.value>=g.max).length} / 3 {tr('complete')}</small>
</div>
<div class="goals">
  {#each groups as group}
    {let items=$derived(ordered.filter(l=>group.pattern.test(l.id)))}
    {let lesson=$derived(items.find(l=>!progress[l.id])??items[0])}
    <a href={'learn.html?lesson='+lesson.id} title={lesson.title}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d={group.icon}/></svg>
      <div>
        <div class="daily"><strong>{group.name}</strong><small>{group.value>=group.max?'✓':group.value+' / '+group.max}</small></div>
        <div class="meter"><i style:width={Math.min(1,group.value/group.max)*100+'%'}></i></div>
      </div>
    </a>
  {/each}
</div>
<Week {revision}/>
<h2 id="practice">{tr('What would you like to practice?')}</h2>
<nav>
<a href="songs.html">
<svg viewBox="0 0 320 90" aria-hidden="true"><path stroke="currentColor" stroke-width="6" stroke-linecap="round" d="M8 45v1m14-12v24m14-41v55m14-44v33m14-25v18m14-34v50m14-60v70m14-52v34m14-22v10m14-18v26m14-41v56m14-40v22m14-15v8m14-26v44m14-60v76m14-65v54m14-37v20m14-16v12m14-26v40m14-30v20m14-13v6m14-6v6"/></svg>
<h2>{tr("Play along →")}</h2><p>{tr("Play a saved song or add a new one.")}</p></a>
<a href="scales.html">
<svg viewBox="0 0 320 90" aria-hidden="true"><path stroke="#8478ae" fill="none" d="M0 10H320M0 24H320M0 38H320M0 52H320M0 66H320M0 80H320M40 10V80M100 10V80M160 10V80M220 10V80M280 10V80"/><g fill="#cbb9ff"><circle cx="70" cy="66" r="8"/><circle cx="190" cy="66" r="8"/><circle cx="70" cy="52" r="8"/><circle cx="190" cy="52" r="8"/><circle cx="70" cy="38" r="8"/><circle cx="130" cy="38" r="8"/><circle cx="250" cy="38" r="8"/><circle cx="130" cy="24" r="8"/></g></svg>
<h2>{tr("Practice scales →")}</h2><p>{tr("Choose a root note, scale and direction. Play at your own pace or go for a high score.")}</p></a>
<a href="frets.html">
<svg viewBox="0 0 320 90" aria-hidden="true"><path stroke="#b48188" d="M0 25H320M0 45H320M0 65H320M50 10V80M120 10V80M200 10V80M270 10V80"/><circle cx="160" cy="45" r="37" fill="#452935" stroke="currentColor" stroke-width="2"/><text x="160" y="58" font-size="38" font-weight="800" text-anchor="middle" fill="currentColor">C</text></svg>
<h2>{tr("Find notes →")}</h2><p>{tr("Play the requested note on the highlighted string or tap its fret.")}</p></a>
<a href="chords.html">
<svg viewBox="0 0 320 90" aria-hidden="true" fill="currentColor"><g fill="none" stroke="currentColor" stroke-width="2"><path d="M40 10H120V80H40ZM56 10V80M72 10V80M88 10V80M104 10V80M40 33H120M40 56H120 M200 10H280V80H200ZM216 10V80M232 10V80M248 10V80M264 10V80M200 33H280M200 56H280M143 45H177L166 34M177 45L166 56"/></g><circle cx="56" cy="45" r="7"/><circle cx="72" cy="45" r="7"/><circle cx="216" cy="68" r="7"/><circle cx="232" cy="45" r="7"/><circle cx="264" cy="21" r="7"/></svg>
<h2>{tr("Practice chords →")}</h2><p>{tr("Play for a high score in one minute or practice tricky changes with a metronome.")}</p></a>
<a href="ear.html">
<svg viewBox="0 0 160 90" aria-hidden="true"><path d="M37 67V43a43 39 0 0 1 86 0V67M37 42h15v33H37ZM123 42H108v33h15ZM67 47V57M80 34V70M93 42V62" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>
<h2>{tr('Ear training')} →</h2><p>{ui('Recognize notes, intervals, chords and rhythms.','Erkenne Töne, Intervalle, Akkorde und Rhythmen.')}</p></a>
<a href="scales.html#patterns"><svg viewBox="0 0 160 90" aria-hidden="true"><path d="M8 15H152M8 35H152M8 55H152M8 75H152M40 15V75M80 15V75M120 15V75" stroke="currentColor" opacity=".6"/>{#each [[20,75],[60,75],[60,55],[100,35],[140,15]] as p}<circle cx={p[0]} cy={p[1]} r="7" fill="currentColor"/>{/each}</svg>
<h2>{tr('Scale patterns')} →</h2><p>{ui('Connect positions across the neck.','Verbinde die Lagen auf dem Griffbrett.')}</p></a>
</nav>
<footer><a href="songs.html" style="color:var(--good);margin-right:24px">{tr("My songs →")}</a><a style="color:var(--gold);display:inline-block;margin-bottom:12px" href="practice.html?scales#records">{tr("View personal bests →")}</a><br>{tr("No guitar? Find the test signal under Settings → Debug.")}</footer>
</main>

<style>
  *{box-sizing:border-box}
  .eyebrow{color:var(--accent)}
  main{width:min(1140px,93%);margin:30px auto}
  a{color:inherit;text-decoration:none}
  .hero{position:relative;isolation:isolate;overflow:hidden;padding:38px 42px;border:1px solid #463765;border-radius:21px;background:#1b1532}
  .eyebrow{font-size:12px;letter-spacing:.11em;text-transform:uppercase}
  h1{font-size:clamp(32px,4vw,48px);letter-spacing:-.05em;line-height:1.13;margin:12px 0;max-width:60%;text-wrap:balance}
  p{margin:0;color:#d0cbe4}
  .play,.path{display:inline-block;font-weight:700}
  .play{margin:26px 18px 0 0;padding:13px 22px;background:var(--good);color:#08241f;border-radius:12px}
  .play:hover{filter:brightness(1.12)}
  .path:hover,footer a:hover{text-decoration:underline}
  h2{margin:27px 0 14px;font-size:22px;letter-spacing:-.035em}
  .goals,nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
  nav{grid-template-columns:repeat(2,minmax(0,1fr))}
  .goals a,nav a{border:1px solid var(--line);border-radius:19px;background:var(--panel);padding:19px}
  .daily{display:flex;align-items:center;justify-content:space-between;gap:10px}
  .daily small{white-space:nowrap;color:var(--muted)}
  main>.daily{margin:30px 0 14px}
  .daily h2{margin:0}
  .goals a{display:flex;align-items:center;gap:14px;padding:18px;border-radius:21px;background:#151623}
  .goals svg{color:#baa3ff;flex:none}
  .goals a>div{flex:1}
  .goals small{color:var(--good)}
  .meter{height:6px;border-radius:10px;background:#303045;overflow:hidden;margin-top:14px}
  .meter i{display:block;height:100%;background:var(--good);border-radius:inherit}
  nav a{--tone:#b194ff;background:linear-gradient(115deg,#171826 42%,color-mix(in srgb,var(--tone) 16%,#141522));padding:24px}
  nav a:first-child{--tone:#61e6cc}
  nav a:nth-child(3){--tone:#ffb476}
  nav a:nth-child(5){--tone:#ee98cc}
  nav a:last-child{--tone:#81baff}
  nav svg{width:37%;height:90px;float:right;margin-left:12px;color:var(--tone)}
  nav h2{margin:0 0 7px;font-size:20px}
  nav p,footer{font-size:14px;color:var(--muted)}
  .goals a:hover,nav a:hover{border-color:var(--accent);filter:brightness(1.13)}
  footer{margin:28px 0;line-height:1.8}
  @media(max-width:1000px){
    nav svg{width:30%}
  }
  @media(max-width:830px){
    .hero{padding:24px 18px}
    .hero p{max-width:70%}
    nav,.goals{grid-template-columns:1fr;gap:10px}
    .goals a{padding:12px 16px}
    nav a{padding:18px}
    main{margin:16px auto}
    .path{margin-top:12px}
    h1{max-width:80%;overflow-wrap:anywhere}
  }
</style>
