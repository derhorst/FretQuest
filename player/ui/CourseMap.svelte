<script lang="ts">
  import {ui,read} from '../src/profile.ts';
  import Midnight from './Midnight.svelte';
  import {tr} from '../src/i18n.ts';
  import {course, recommended, stars, type Lesson, type Progress} from '../src/course.ts';
  import {grades, ordered, findLessons, nextLesson} from '../src/lesson-map.ts';
  import {roundCount} from '../src/lesson-rounds.ts';

  let {start,exam}: {start:(lesson:Lesson)=>void;exam:(grade:number)=>void} = $props();
  let progress = $state.raw<Progress>({});
  let query = $state('');
  let cards=$state(false);
  let expanded=$state<number>();
  let topics = $state(false);
  let unfinished = $state(false);
  const lengthKey = 'guitar-detect.lessonLength.v1';
  function savedLength(){
    try {
      const value=localStorage.getItem(lengthKey);
      if(value==='short'||value==='intensive') return value;
    } catch { /* Storage is optional. */ }
    return 'standard';
  }
  let length = $state<string>(savedLength());
  function setLength(value:string){
    length=value;
    try { localStorage.setItem(lengthKey,value); } catch { /* Session only. */ }
  }

  // The exercise controller owns the active round. The map receives a snapshot on return.
  let badges=$state.raw<boolean[]>([]);
  export function refresh(records:Progress){
    progress={...records};
    badges=grades.map((_,i)=>read('badge.'+(i+1),false));
  }
  export function selection(){ return length; }
  export function following(lesson:Lesson,records:Progress){
    return nextLesson(lesson,topics,query,unfinished,records);
  }
  export function lengthText(lesson:Lesson,count=roundCount(lesson,length)){
    return (count>1?count+' × ':'')+lesson.steps.length+tr(' notes');
  }
  const byTopic=[...new Set(course.map(l=>l.path))].map((title,i)=>({
    title,level:tr('Topic'),tone:grades[i%grades.length].tone,goal:'',lessons:course.filter(l=>l.path===title)
  }));
  const ranks=[tr('Newcomer'),tr('String starter'),tr('Explorer'),tr('Guitarist'),tr('Stage ready')];
  let groups=$derived((topics?byTopic:grades).map((group,i)=>({
    ...group,number:i+1,
    done:group.lessons.filter(l=>progress[l.id]).length,
    visible:findLessons(group.lessons,query).filter(l=>!unfinished||!progress[l.id])
  })).filter(group=>group.visible.length));
  let matches=$derived(groups.reduce((sum,g)=>sum+g.visible.length,0));
  let done=$derived(course.filter(l=>progress[l.id]).length);
  let total=$derived(course.reduce((sum,l)=>sum+stars(progress[l.id]),0));
  let first=$derived(ordered.find(l=>!progress[l.id]));
  let next=$derived((topics?course.find(l=>recommended(l,progress)&&!progress[l.id]):first)
    ??course.find(l=>progress[l.id]!==7)??course[0]);
</script>

<header>
  <Midnight />
  <small id="rank">{ranks[done===course.length?4:done>=10?3:done>=6?2:done>=2?1:0]} · {total*50} XP</small>
  <h1>{tr('Your practice plan')}</h1>
  <p id="stats">{done} / {course.length}{tr(' lessons · ★ ')}{total} / {course.length*3}</p>
  <progress id="progress" max={course.length} value={done}></progress>
  <div class="lessonOptions">
    <button id="resume" class="primary" onclick={()=>start(next)}>
      {done===course.length?tr('Repeat'):done?tr('Next'):tr('Get started')} · {next.title} →
    </button>
    <label>{tr('Exercise length')}
      <select id="lessonLength" value={length} onchange={event=>setLength(event.currentTarget.value)}>
        <option value="short">{tr('Short · 1 pass')}</option>
        <option value="standard">Standard</option>
        <option value="intensive">{tr('Intensive · double')}</option>
      </select>
    </label>
  </div>
</header>
<div role="navigation" class="practiceLinks" aria-label={tr('Free practice')}>
  <a href="chords.html">{tr('Chord changes ↗')}</a>
  <a href="frets.html">{tr('Find notes ↗')}</a>
  <a href="scales.html">{tr('Practice scales ↗')}</a>
  <a href="ear.html">{tr('Ear training')} ↗</a>
  <a href="songs.html">{tr('My songs ↗')}</a>
</div>
<div class="filters">
  <div class="views">
    <button aria-pressed={!topics&&!cards} onclick={()=>{topics=false;cards=false;expanded=undefined}}>{ui('Map','Karte')}</button>
    <button id="grades" aria-pressed={!topics&&cards} onclick={()=>{topics=false;cards=true}}>{tr('By level')}</button>
    <button id="topics" aria-pressed={topics} onclick={()=>topics=true}>{tr('By topic')}</button>
  </div>
  <input id="search" type="search" aria-label={tr('Search lessons')} placeholder={tr('Search for CAGED, blues…')} bind:value={query}>
  <label><input id="unfinished" type="checkbox" bind:checked={unfinished}> {tr('Incomplete only')}</label>
  <button id="clearFilters" onclick={()=>{query='';unfinished=false}}>{tr('Reset')}</button>
</div>
<p class="resultLine"><span id="matches" role="status">{matches?matches+tr(' of ')+course.length+tr(' lessons'):tr('No matching lessons. Change your search or filter.')}</span> {tr('· All lessons available')}</p>
<details class="rules">
  <summary>{tr('How do I earn stars?')}</summary>
  {tr('Earn one star for finishing, one for completing every round without mistakes or hints, and one for playing the entire exercise with the microphone. Each new star earns 50 XP.')}
</details>
<div id="paths">
  {#each groups as group (group.title)}
    {let open=$derived(cards||topics||!!query||group.number===(expanded??(groups.find(g=>g.visible.includes(next))??groups[0]).number))}
    <section class={["lane",{world:!topics&&!cards}]} style:--tone={group.tone}>
      <h2>
        {#if !topics&&!cards}<button class="worldToggle" aria-expanded={open} onclick={()=>expanded=open?0:group.number}>{open?'−':'+'}</button>{/if}
        <strong>{topics?'#':group.number}</strong>
        <span><small>{group.level}{topics?'':tr(' · Level ')+group.number}</small>{group.title}</span>
        {#if !topics&&badges[group.number-1]}<span title={ui('Level badge','Levelabzeichen')}>🏅</span>{/if}
        <span class="count">{group.done} / {group.lessons.length}</span>
      </h2>
      {#if open}
      {#if group.goal}<p>{group.goal}</p>{/if}
      <div class="list">
        {#each group.visible as lesson (lesson.id)}
          {let n = $derived(stars(progress[lesson.id]))}
          <button class={{recommended:lesson===next,completed:n>0}} onclick={()=>start(lesson)}>
            {group.lessons.indexOf(lesson)+1} · {lesson.title}
            {#if lesson.id.startsWith('ear')}<span class="earIntro">{lesson.tip}</span>{/if}
            <span>{topics?'':lesson.path+' · '}{lengthText(lesson)}</span>
            <span>{n?'★'.repeat(n)+'☆'.repeat(3-n)+tr(' · Repeat'):
              (topics?recommended(lesson,progress):lesson===first)?tr('Recommended →'):tr('Start →')}</span>
          </button>
        {/each}
      </div>
      {#if !topics&&!query}
        <button class="checkpoint" onclick={()=>exam(group.number)}>⚑ {ui('Level check · 3 challenges','Levelprüfung · 3 Aufgaben')} →</button>
      {/if}
      {/if}
    </section>
  {/each}
</div>
