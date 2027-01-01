<script lang="ts">
  import PageHeader from '../shared/PageHeader.svelte';
  import Encore from './Encore.svelte';
  import Studio from './Studio.svelte';
  import {tick} from 'svelte';
  import {ui,read} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {course, recommended, stars, type Lesson, type Progress} from './course.ts';
  import {grades, ordered, findLessons, nextLesson, lessonLocation} from './lesson-map.ts';
  import {roundCount} from './lesson-rounds.ts';

  let {start,exam,visible=true}: {visible?:boolean;start:(lesson:Lesson)=>void;exam:(grade:number)=>void} = $props();
  let progress = $state.raw<Progress>({});
  let query = $state('');
  let cards=$state(false);
  let expanded=$state<number>();
  let selected=$state<Record<number,number>>({});
  const moduleLabel=ui('Module','Modul');
  function selectModule(level:number,number:number){
    selected[level]=number;
    expanded=level;
  }
  async function showLevel(level:number,number?:number){
    if(number)selectModule(level,number);
    else expanded=level;
    // Collapsing the previous level can move the selected one above the viewport.
    await tick();
    const header=document.getElementById('level-'+level);
    header?.querySelector<HTMLButtonElement>(number?'.modulePicker [aria-pressed=true]':'.worldToggle')?.focus({preventScroll:true});
    header?.scrollIntoView({block:'start'});
  }
  const paths=[
    ['Rock','chord1 chord3 beat1 strum1 strum3 rock2 groove1 groove2 groove3 groove4 technique1 rock1 barre2 scale2 blues1 phrase1'],
    ['Blues','scale1 blues1 blues2 blues3 shuffle1 shuffle2 phrase1 phrase2 phrase3 ear15 aim1 aim2 aim3'],
    [ui('Acoustic','Akustik'),'chord1 chord2 chord3 time2 strum1 strum2 strum3 strum4 chord4 open3 time3 time4 walk1 walk2 walk3 walk4 final1 study1'],
    ['Fingerstyle','basics2 pick1 pick2 beat3 pick3 roll1 finger1 finger2 finger3 finger4 lines1 guide2 study2'],
    [ui('Rhythm guitar','Rhythmusgitarre'),'beat1 time1 strum1 strum2 strum3 strum4 time3 time4 rock2 groove1 groove2 groove3 groove4'],
    [ui('Triads & arranging','Dreiklänge und Arrangieren'),'caged1 caged2 voicing1 triad1 triad2 triad3 triad4 ear16 arrange1 arrange2 arrange3'],
    [ui('Lead guitar','Leadgitarre'),'solo1 solo2 beat2 gym1 gym2 scale1 scale2 major3 major4 link1 link2 link3 link4 major9']
  ];
  let route=$state(-1);
  let itinerary=$derived(route<0?[]:paths[route][1].split(' ').map(id=>ordered.find(l=>l.id===id)!));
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
  export function refresh(records:Progress,returning?:Lesson){
    if(returning&&!topics&&!cards){
      const {level,number,unit}=lessonLocation(returning);
      const nextUnit=grades[level-1].units.findIndex(u=>u.lessons.some(l=>!records[l.id]));
      selectModule(level,unit.lessons.every(l=>records[l.id])&&nextUnit>=0?nextUnit+1:number);
    }
    progress={...records};
    badges=grades.map((_,i)=>read('badge.'+(i+1),false));
  }
  export function selection(){ return length; }
  export function following(lesson:Lesson,records:Progress){
    if(route>=0)return itinerary.slice(itinerary.findIndex(l=>l.id===lesson.id)+1).find(l=>!unfinished||!records[l.id]);
    return nextLesson(lesson,topics,query,unfinished,records);
  }
  export function lengthText(lesson:Lesson,count=roundCount(lesson,length)){
    const size=lesson.steps.length;
    return (count>1?count+' × ':'')+(lesson.id.startsWith('ear')&&!lesson.recall?
      ui('3 questions','3 Fragen'):size+ui(' steps',' Schritte'));
  }
  const byTopic=[...new Set(ordered.map(l=>l.path))].map(title=>({
    title,level:tr('Topic'),goal:'',lessons:ordered.filter(l=>l.path===title),
    units:[],exam:[]
  }));
  const ranks=[tr('Newcomer'),tr('String starter'),tr('Explorer'),tr('Guitarist'),tr('Stage ready')];
  let groups=$derived((topics?byTopic:grades).map((group,i)=>({
    ...group,number:i+1,
    done:group.lessons.filter(l=>progress[l.id]).length,
    visible:findLessons(group.lessons,query).filter(l=>!unfinished||!progress[l.id])
  })).filter(group=>group.visible.length));
  // Filters show all matching modules, even when another module was selected.
  let browsing=$derived(!topics&&!cards&&!query.trim()&&!unfinished);
  let matches=$derived(groups.reduce((sum,g)=>sum+g.visible.length,0));
  let done=$derived(course.filter(l=>progress[l.id]).length);
  let total=$derived(course.reduce((sum,l)=>sum+stars(progress[l.id]),0));
  let first=$derived(ordered.find(l=>!progress[l.id]));
  let next=$derived(route>=0?(itinerary.find(l=>!progress[l.id])??itinerary[0]):(topics?ordered.find(l=>recommended(l,progress)&&!progress[l.id]):first)
    ??course.find(l=>progress[l.id]!==7)??course[0]);
</script>

<PageHeader photo title={tr('Your practice plan')}
  eyebrow={ranks[done===course.length?4:done>=10?3:done>=6?2:done>=2?1:0]+' · '+total*50+' XP'}>
  <div class="courseMeta">{grades.length} {ui('levels','Stufen')} · {grades.reduce((n,g)=>n+g.units.length,0)} {ui('modules','Module')} · {course.length} {tr('lessons')}</div>
  <p id="stats">{done} / {course.length} {tr('complete')} · ★ {total} / {course.length*3}</p>
  <progress id="progress" max={course.length} value={done}></progress>
  <div class="lessonOptions">
    <button id="resume" class="appAction" onclick={()=>start(next)}>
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
</PageHeader>
<div class="pageBody">
<div role="navigation" class="practiceLinks" aria-label={tr('Free practice')}>
  <a href="chords.html">{tr('Chord changes ↗')}</a>
  <a href="frets.html">{tr('Find notes ↗')}</a>
  <a href="scales.html">{tr('Practice scales ↗')}</a>
  <a href="ear.html">{tr('Ear training')} ↗</a>
  <a href="songs.html">{tr('My songs ↗')}</a>
</div>
{#if browsing&&route<0}
<div class="journey" aria-label={ui('Level map','Levelkarte')}>
 {#each grades as g,i}
   {let count=$derived(g.lessons.filter(l=>progress[l.id]).length)}
   <button title={g.title} aria-label={g.title} onclick={()=>showLevel(i+1)} class={{finished:count===g.lessons.length}}>
     <strong>{badges[i]?'🏅':i+1}</strong><small>{count}/{g.lessons.length}</small>
   </button>
 {/each}
</div>
{/if}
<div class="routes">
 <select aria-label={ui('Learning path','Lernpfad')} bind:value={route} onchange={()=>{query='';unfinished=false}}>
  <option value={-1}>{ui('Full course','Gesamter Kurs')}</option>
  {#each paths as p,i}<option value={i}>{p[0]}</option>{/each}
 </select>
 <button onclick={()=>exam(-1)}>{ui('Find my level','Einstufung starten')} →</button>
</div>
{#if visible}<Studio {visible}/>{/if}
{#if route>=0}
 <section class="lane">
   <h2>{paths[route][0]} · {itinerary.filter(l=>progress[l.id]).length}/{itinerary.length}</h2>
   {@render lessonList(itinerary,itinerary)}
 </section>
{:else}
<div class="filters">
  <div class="views">
    <button aria-pressed={!topics&&!cards} onclick={()=>{topics=false;cards=false;expanded=undefined;selected={}}}>{ui('Map','Karte')}</button>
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
    {let open=$derived(!browsing||group.number===(expanded??(groups.find(g=>g.visible.includes(next))??groups[0]).number))}
    {let current=$derived(selected[group.number]??(group.units.findIndex(u=>u.lessons.some(l=>!progress[l.id]))+1||1))}
    <section id={'level-'+group.number} class={["lane",{world:!topics&&!cards}]}>
      <h2>
        {#if browsing}<button class="worldToggle" aria-label={group.title} aria-expanded={open} onclick={()=>{if(open)expanded=0;else void showLevel(group.number)}}>{open?'−':'+'}</button>{/if}
        <strong>{topics?'#':group.number}</strong>
        <span><small>{group.level}{topics?'':tr(' · Level ')+group.number}</small>{group.title}</span>
        {#if !topics&&badges[group.number-1]}<span title={ui('Level badge','Levelabzeichen')}>🏅</span>{/if}
        <span class="count">{group.done} / {group.lessons.length}</span>
      </h2>
      {#if group.goal}<p>{group.goal}</p>{/if}
      {#if open}
      {#if browsing}
        <div class="modulePicker" role="group" aria-label={ui('Choose a module','Modul wählen')}>
          {#each group.units as unit,i}
            {let count=$derived(unit.lessons.filter(l=>progress[l.id]).length)}
            <button aria-pressed={current===i+1} onclick={()=>selectModule(group.number,i+1)}>
              <span>{moduleLabel} {i+1} <b>{count===unit.lessons.length?'✓':count+' / '+unit.lessons.length}</b></span>
              {unit.title}
            </button>
          {/each}
        </div>
      {/if}
      {#if topics}
        {@render lessonList(group.visible,group.lessons)}
      {:else}
        {#each group.units as unit,i}
          {let visible=$derived(unit.lessons.filter(l=>group.visible.includes(l)))}
          {#if visible.length&&(!browsing||current===i+1)}
            <div class="moduleIntro">
              <h3>{moduleLabel} {i+1} · {unit.title}</h3>
              <p>{unit.why}</p>
            </div>
            {@render lessonList(visible,group.lessons)}
            {#if browsing}
              <aside class="selfCheck">
                <strong>{ui('Check yourself','Selbsttest')}</strong> {unit.check}
                {#if current<group.units.length}
                  <button onclick={()=>showLevel(group.number,current+1)}>
                    {ui('Next module','Nächstes Modul')} · {group.units[current].title} →
                  </button>
                {/if}
              </aside>
            {/if}
          {/if}
        {/each}
      {/if}
      {#if !topics&&!query}
        <div class="exam">
          <div>
            <strong>⚔ {ui('Boss · Level check','Boss · Levelprüfung')} {group.number}</strong>
            <p>{group.exam.map(l=>l.title).join(' · ')}</p>
            <p>{ui('The final performance adds two opening bars. Keep the pulse as you move into the study.','Das Finale beginnt mit zwei zusätzlichen Takten. Halte den Puls beim Übergang in die Etüde.')}</p>
          </div>
          <button class="checkpoint" onclick={()=>exam(group.number)}>⚑ {ui('Start check','Prüfung starten')} →</button>
        </div>
        <Encore level={group.number}/>
      {/if}
      {/if}
    </section>
  {/each}
</div>

{/if}
</div>
{#snippet lessonList(lessons:Lesson[],all:Lesson[])}
  <div class="list">
    {#each lessons as lesson (lesson.id)}
      {let n=$derived(stars(progress[lesson.id]))}
      <button class={{recommended:lesson===next,completed:n>0}} onclick={()=>start(lesson)}>
        <strong>{all.indexOf(lesson)+1} · {lesson.title}</strong>
        <span class="lessonBrief">{lessonLocation(lesson).unit.objectives[lesson.id]}</span>
        <span>{topics?tr('Level ')+lessonLocation(lesson).level:lesson.path} · {lengthText(lesson)}</span>
        <span>{n?'★'.repeat(n)+'☆'.repeat(3-n)+tr(' · Repeat'):
          (topics?recommended(lesson,progress):lesson===first)?tr('Recommended →'):tr('Start →')}</span>
      </button>
    {/each}
  </div>
{/snippet}

<style>
  .routes{display:flex;gap:8px;flex-wrap:wrap}
  .routes select{background:var(--panel);border:1px solid var(--line);color:var(--text);border-radius:5px;padding:9px;font:inherit}
  .journey{display:flex;position:relative;justify-content:space-between;margin:18px 0 24px}
  .journey:before{content:'';position:absolute;inset:23px 4% auto;border-top:3px dashed var(--line)}
  .journey button{position:relative;display:grid;justify-items:center;gap:5px;color:var(--tone);border:0;background:none;padding:0;min-width:0}
  .journey strong{border-radius:50%;border:2px solid currentColor;width:clamp(32px,8vw,48px);aspect-ratio:1;display:grid;place-items:center;background:var(--panel)}
  .journey button:hover strong,.journey .finished strong{background:var(--tone);color:var(--bg)}
  .journey small{font-size:11px}
  .world{scroll-margin-top:78px}
  .world h2{position:relative}
  .worldToggle::after{content:'';position:absolute;inset:0;cursor:pointer}
  .selfCheck button{display:block;margin:12px 0 0;text-align:left;color:var(--good)}
  .courseMeta{font-size:14px;color:var(--accent);margin:14px 0 8px}
  .modulePicker{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:18px 0}
  .modulePicker button{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:14px;text-align:left;overflow-wrap:anywhere}
  .modulePicker span{display:flex;justify-content:space-between;font-size:12px;width:100%;color:var(--muted)}
  .modulePicker b{color:var(--good)}
  .modulePicker button[aria-pressed=true]{border-color:var(--accent);background:var(--tint)}
  .moduleIntro{margin:22px 0 12px}
  h3{margin:0 0 6px;font-size:18px}
  .moduleIntro p,.selfCheck,.exam p{font-size:14px;line-height:1.55;color:var(--muted);max-width:76ch}
  .list .lessonBrief{font-weight:400;line-height:1.45;margin:2px 0 6px;color:var(--muted)}
  .list button{min-width:0;overflow-wrap:anywhere}
  .selfCheck{background:var(--bg);border-radius:5px;padding:12px 16px;margin:14px auto}
  .selfCheck strong{color:var(--good);margin-right:5px}
  .exam{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-top:1px solid var(--line);margin-top:20px;padding-top:16px}
  .exam p{margin:5px 0 0}
  .exam button{margin:0}
  @media(max-width:820px){.modulePicker{grid-template-columns:repeat(2,minmax(0,1fr))}.modulePicker button{padding:10px;font-size:13px}.modulePicker button:last-child{grid-column:1/-1}}
</style>
