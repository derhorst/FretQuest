<script lang="ts">
  import {day as dailyGoals,changed,ui} from '../progress/profile.ts';
  import {historyKey,readChanges,type Change} from '../drills/chord-round.ts';
  import PageHeader from '../shared/PageHeader.svelte';
  import Plan from './Plan.svelte';
  import Week from './Week.svelte';
  let revision=$state(0);
  import {onMount} from 'svelte';
  import {tr} from '../i18n/i18n.ts';
  import {course,type Progress} from '../course/course.ts';
  import {maxStars,readStars} from '../course/lesson-rating.ts';
  import {ordered,grades} from '../course/lesson-map.ts';
  import {initRecords,records} from '../progress/shared.ts';
  let today=$state(dailyGoals());
  let changes=$state.raw<Change[]>([]);
  let progress=$state.raw<Progress>({});
  function refresh(){
    today=dailyGoals();revision++;changed.update(n=>n+1);
    try {
      progress=Object.fromEntries(course.map(l=>[l.id,readStars(records.getItem('guitar-detect.learn.v1.'+l.id))]));
      changes=readChanges(records.getItem(historyKey));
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
  const next=$derived(ordered.find(l=>!progress[l.id])??course.find(l=>progress[l.id]<maxStars)??course[0]);
  const level=$derived(grades.findIndex(g=>g.lessons.includes(next))+1);
  const completed=$derived(course.filter(l=>progress[l.id]).length);
  const pair=$derived(next.id==='chord3'||next.id==='chord4');
  const groups=$derived([
    {name:tr('Hit 20 notes'),pattern:/^(scale|major|bridge)/,value:today.hits,max:20,
      icon:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12'},
    {name:tr('Finish two drills'),pattern:/^(chord|open|caged)/,value:today.drills,max:2,
      icon:'M14 2L4 14H11L10 22 20 9H13Z'},
    {name:tr('Perfect round'),pattern:/^ear/,value:today.perfect,max:1,
      icon:'M12 2Q13 8 8 11L7 7Q0 18 12 22Q26 18 12 2Z'}
  ]);
</script>

<svelte:head><title>{tr('Fretted · Home')}</title></svelte:head>
<main>
<PageHeader photo eyebrowLink="learn.html"
  eyebrow={ui('Learning path','Lernpfad')+'  /  '+tr('Level ')+level}
  title={pair?next.steps[0]+' → '+next.steps[1]:next.title}>
  <p>{pair?next.title:grades[level-1].title} · {completed} / {course.length} {tr('lessons')}</p>
  <a class="appAction play" href={'learn.html?lesson='+encodeURIComponent(next.id)}>{ui('Start lesson','Lektion starten')}</a>
</PageHeader>
<div class="below">
<Plan {next} {changes} {progress} {revision}/>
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
  <a href="songs.html">{tr("Play along →")}</a>
  <a href="scales.html">{tr("Practice scales →")}</a>
  <a href="frets.html">{tr("Find notes →")}</a>
  <a href="chords.html">{tr("Practice chords →")}</a>
  <a href="ear.html">{tr('Ear training')} →</a>
  <a href="scales.html#patterns">{tr('Scale patterns')} →</a>
</nav>
</div>
</main>
<style>
  *{box-sizing:border-box}
  .below a{color:inherit;text-decoration:none}
  .below{width:var(--page-width);margin:auto}
  p{font-size:clamp(14px,1.5vw,17px);color:var(--muted);margin:12px 0 0}
  .play:before{content:'';border-block:6px solid transparent;border-left:10px solid currentColor}
  .below{padding-bottom:44px}
  h2{font:500 clamp(24px,3vw,32px)/1.12 var(--serif);letter-spacing:-.035em;margin:0}
  .daily{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .below>.daily,#practice{padding-top:28px;border-top:1px solid var(--line)}
  small{color:var(--muted)}
  .goals,nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px 32px;margin:18px 0 24px}
  .goals a{display:flex;align-items:center;gap:12px}
  .goals a>div{flex:1}
  .goals svg{color:var(--accent);flex:none}
  .meter{height:5px;background:var(--line);margin-top:7px}
  .meter i{height:100%;display:block;background:var(--accent)}
  nav a{padding:10px 0;border-bottom:1px solid var(--line);font-size:16px;font-weight:600}
  nav a:hover,.goals a:hover{color:var(--accent)}
  @media(max-width:720px){
    .goals{grid-template-columns:1fr}
    nav{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 18px}
  }
</style>
