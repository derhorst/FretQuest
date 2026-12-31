<script lang="ts">
  import {prefs,ui} from '../../src/progress/profile.ts';
  import {initRecords,records} from '../../src/progress/shared.ts';
  import {onMount} from 'svelte';
  import {positionsFor,scaleId,scaleBest} from '../../src/scales/scales.ts';
  import ScalePreview from './ScalePreview.svelte';
  import {essentials,recentScales,exerciseFromUrl,exerciseUrl} from '../../src/scales/scale-history.ts';
  import type {Exercise} from '../../src/scales/scale-panel.ts';
  import {untrack} from 'svelte';
  import {tr,translateMarkup} from '../../src/i18n/i18n.ts';
  import {roots,scales,boxesFor,boxLabel,scalePattern} from '../../src/scales/scales.ts';
  import {loadExercise,nextRoot} from '../../src/scales/scale-panel.ts';
  import {gridSelection,type Variant} from '../../src/scales/scale-grid.ts';
  import {pauseMenu} from '../../src/playback/practice-state.ts';

  let {picker=false}:{picker?:boolean}=$props();
  const params=new URLSearchParams(location.search);
  const initial=exerciseFromUrl(params);
  let adaptive=$state(params.get('adaptive')!=='off');
  const directions:Record<string,string>={both:'Up and down',up:'Ascending',down:'Descending'};
  let root=$state(0),name=$state('Major'),octaves=$state(1),direction=$state('both');
  let scoresReady=$state(false);
  onMount(()=>{if(picker)void initRecords().then(()=>scoresReady=true);});
  function best(e:Exercise){
    if(!scoresReady)return '';
    const n=scaleBest(records,scaleId(e.root,e.name,e.octaves,e.direction,e.segment,e.box));
    return n?'★ '+n+' BPM':'';
  }
  let bpm=$state(prefs.bpm),goal=$state(160),step=$state(prefs.step);
  let section=$state(false),first=$state(1),last=$state(4),passes=$state(prefs.passes);
  let fullDirection='both';
  let box=$state<number>();
  let view=$state(location.hash.slice(1)||'quick');
  const key=Number(params.get('root')??7);
  let previewName=$state(params.get('scale')==='minor'?'Minor pentatonic':'Major');
  let previewRoot=$state(Number.isInteger(key)&&roots[key]?key:7);
  function saveFilters(){
    const url=new URL(location.href);
    url.searchParams.set('root',String(previewRoot));
    url.searchParams.set('scale',previewName==='Major'?'major':'minor');
    history.replaceState(null,'',url);
  }
  const previews=$derived(positionsFor(previewName).map(box=>({
    root:previewRoot,name:previewName,octaves:1,direction:'both',box,bpm,goal,step
  })));
  const count=$derived(scalePattern(root,name,octaves,box).length);
  const low=$derived(Math.min(first,count-1));
  const high=$derived(Math.min(Math.max(low+1,last),count));
  const segment=$derived(section?{first:low,last:high,passes}:undefined);

  let recent=$state<Exercise[]>(untrack(()=>picker?recentScales():[]));
  export function customize(){
    const url=new URL('scales.html',location.href);
    url.searchParams.set('exercise',JSON.stringify({root,name,octaves,direction,bpm,goal,step,segment,box}));
    if(!adaptive)url.searchParams.set('adaptive','off');
    url.hash='custom';
    location.assign(url);
  }
  function select(e:Exercise){
    location.assign(exerciseUrl(e,adaptive));
  }
  function launch(){
    refresh();
    select({root,name,octaves,direction,bpm,goal,step,segment,box});
  }
  function clamp(n:number,min:number,max:number,fallback:number){
    return Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):fallback;
  }
  function refresh(fromGrid=false){
    if(box&&!positionsFor(name).includes(box))box=undefined;
    bpm=clamp(bpm,30,240,50);
    goal=Math.max(bpm,clamp(goal,30,240,160));
    step=clamp(step,1,210,5);
    first=low;
    last=high;
    $loadExercise?.({root,name,octaves,direction,bpm,goal,step,segment,box},fromGrid);
  }
  function choose(index:number,scale:string,v:Variant){
    (document.getElementById('records') as HTMLDialogElement|null)?.close();
    root=index;
    name=scale;
    box=v.box;
    octaves=v.octaves;
    direction=v.direction;
    section=!!v.segment;
    if(v.segment)({first,last,passes}=v.segment);
    refresh(true);
  }
  export function showRecords(){
    $pauseMenu();
    gridSelection.set({current:{name,octaves,direction,segment,box},start:choose});
    (document.getElementById('records') as HTMLDialogElement).showModal();
  }
  export function label(){
    const part=segment?' · '+low+'–'+high+' × '+passes:'';
    return roots[root]+' · '+tr(name)+' · '+(box?boxLabel(name,box)+' · ':octaves+tr(' oct. '))+tr(directions[direction])+part;
  }
  $effect(()=>{
    if(!picker&&!$loadExercise)return;
    untrack(()=>{
      if(initial){
        ({bpm,goal,step}=initial);
        fullDirection=initial.direction;
        choose(initial.root,initial.name,initial);
      }else refresh();
      if(picker)return;
      nextRoot.set(()=>{root=(root+1)%roots.length;refresh();});
      if(location.hash==='#records')showRecords();
    });
  });
</script>
<svelte:window onhashchange={()=>view=location.hash.slice(1)||'quick'}
  onpageshow={event=>{if(picker&&event.persisted)recent=recentScales();}}/>
{#if picker}
<main id="quickScales">
  <div class="top">
    <h1>{tr('Scales')}</h1>
    <a href="practice.html?scales#records">{tr('View personal bests →')}</a>
  </div>
  <nav>
    {#each [['quick','Quick selection'],['patterns','Scale patterns'],['custom','Customize exercise']] as [id,title]}
      <a href={'#'+id} aria-current={view===id?'page':undefined}>{tr(title)}</a>
    {/each}
  </nav>
  {#if view==='custom'}
    <section class="menu" {@attach translateMarkup}>
      {@render controls()}
      <button class="primary" onclick={launch}>{tr('Start exercise →')}</button>
    </section>
  {:else if view==='patterns'}
    <div class="filters" onchange={saveFilters}>
      <select aria-label={tr('Root note')} bind:value={previewRoot}>
        {#each roots as note,i}<option value={i}>{note}</option>{/each}
      </select>
      <select aria-label={tr('Scale')} bind:value={previewName}>
        {#each ['Major','Minor pentatonic'] as type}<option value={type}>{tr(type)}</option>{/each}
      </select>
    </div>
    <p class="sub">{tr('Start on the root, climb to the top, descend to the lowest note and return to the root.')}</p>
    <div class="neckScroll">
      <svg class="wholeNeck" viewBox="0 0 770 174" role="img" aria-label={tr('Scale patterns')}>
        {#each Array(20) as _,f}
          <path d={'M'+(24+f*38)+' 24v90'} stroke="#87755d" stroke-width={f?1:4}/>
          {#if f}<text x={5+f*38} y="14" font-size="12" text-anchor="middle" fill="#e7ddcc">{f}</text>{/if}
        {/each}
        {#each Array(6) as _,s}<path d={'M24 '+(24+s*18)+'h722'} stroke="#bbb0a2" stroke-width={1+s*.2}/>{/each}
        {#each previews.slice(0,5) as e}
          {let notes=$derived(scalePattern(e.root,e.name,1,e.box))}
          {let start=$derived(Math.min(...notes.map(s=>Number(s.slice(1)))))}
          {let end=$derived(Math.max(...notes.map(s=>Number(s.slice(1)))))}
          {#each notes as pos}
            {let tonic=$derived(([64,59,55,50,45,40][+pos[0]-1]+Number(pos.slice(1)))%12===e.root)}
            <circle cx={Math.max(11,5+38*Number(pos.slice(1)))} cy={24+(+pos[0]-1)*18} r={tonic?7:5} fill={tonic?'var(--gold)':'var(--good)'}/>
          {/each}
          <rect x={Math.max(1,start*38-12)} width={(end-start+1)*38-4} y={128+e.box%2*22} rx="7" height="19" fill={'hsl('+(6+e.box*12)+' 36% 34%)'}/>
          <text x={5+19*(start+end)} y={142+e.box%2*22} fill="white" text-anchor="middle" font-size="13">{e.box}</text>
        {/each}
      </svg>
    </div>
    <div class="choices">
      {#each previews as e}
        {#if e.box===6}<h3 style="grid-column:1/-1">{ui('Connect positions','Lagen verbinden')}</h3>{/if}
        <button onclick={()=>select(e)}>
          <span class="caption"><strong>{boxLabel(e.name,e.box)}</strong><small>{roots[e.root]} {tr(e.name)} {best(e)}</small></span>
          <span><ScalePreview exercise={e}/></span>
        </button>
      {/each}
    </div>
  {:else}
  {#each [recent,essentials.map(e=>({...e,bpm:prefs.bpm,step:prefs.step}))] as group,i}
    {#if group.length}
      <h3>{tr(i?'Scale essentials':'Recently played')}</h3>
      <div class="choices">
        {#each group as e}
          <button onclick={()=>select(e)}>
            <span class="caption"><strong>{roots[e.root]} {tr(e.name)}</strong>
            {#if best(e)}<small>{best(e)}</small>{/if}
            {#if !i}
              <small>{e.box?boxLabel(e.name,e.box)+' · ':e.octaves+tr(' oct. ')}{tr(directions[e.direction])}
                {#if e.segment} · {e.segment.first}–{e.segment.last} × {e.segment.passes}{/if}
              </small>
              <small>{e.bpm} → {e.goal} BPM · +{e.step}</small>
            {/if}
            </span>
            <span><ScalePreview exercise={e}/></span>
          </button>
        {/each}
      </div>
    {/if}
  {/each}
  {/if}
</main>
{/if}

{#snippet controls()}
  <div class="controls" id="scaleOptions" onchange={()=>refresh()}>
    <label>Root note<select id="rootNote" bind:value={root}>
      {#each roots as note,i}<option value={i}>{note}</option>{/each}
    </select></label>
    <label>Scale<select id="scaleName" bind:value={name}>
      {#each [...scales.keys()] as scale}<option value={scale}>{tr(scale)}</option>{/each}
    </select></label>
    {#if boxesFor(name).length}
      <label>{tr('Scale patterns')}<select id="scaleBox" bind:value={box}>
        <option value={undefined}>{tr('Octaves')}</option>
        {#each positionsFor(name) as n}<option value={n}>{boxLabel(name,n)}</option>{/each}
      </select></label>
    {/if}
    <label hidden={!!box}>Range<select id="octaves" bind:value={octaves}>
      <option value={1}>1 octave</option><option value={2}>2 octaves</option>
    </select></label>
    <label>Direction<select id="direction" disabled={section} bind:value={direction}>
      {#each Object.entries(directions) as [key,text]}<option value={key}>{tr(text)}</option>{/each}
    </select></label>
    <label>Starting tempo (BPM)<input id="scaleBpm" type="number" min="30" max="240" bind:value={bpm} required></label>
    <label>Target tempo (BPM)<input id="scaleGoal" type="number" min="30" max="240" bind:value={goal} required></label>
    <label>Tempo increase (BPM)<input id="scaleStep" type="number" min="1" max="210" bind:value={step} required></label>
  </div>
  <div id="parts" class="controls" onchange={()=>refresh()}>
    <label class="check"><input type="checkbox" id="partEnabled" bind:checked={section}
      onclick={event=>{
        if(event.currentTarget.checked)fullDirection=direction;
        direction=event.currentTarget.checked?'both':fullDirection;
      }}> Repeat section</label>
    <div id="partFields" hidden={!section}>
      <label>{box?ui('From note','Ab Ton'):tr('From degree')}<select id="partFirst" bind:value={first}>
        {#each Array(count-1) as _,i}<option value={i+1}>{i+1}</option>{/each}
      </select></label>
      <label>{box?ui('To note','Bis Ton'):tr('To degree')}<select id="partLast" bind:value={last}>
        {#each Array(count-low) as _,i}<option value={low+i+1}>{low+i+1}</option>{/each}
      </select></label>
      <label>Repetitions<select id="passes" bind:value={passes}>
        {#each [1,2,3,4,6,8] as n}<option value={n}>{n}</option>{/each}
      </select></label>
    </div>
  </div>
  <div class="tempoOnly"><label class="check"><input type="checkbox" id="adaptive" bind:checked={adaptive}> {tr('Increase after 2 perfect rounds')}</label></div>
{/snippet}

<style>
  .neckScroll{overflow:auto;--good:#81d1ab;--gold:#ffcf77;background:var(--black);border-radius:8px;padding:14px 6px;margin:12px 0}
  .wholeNeck{width:100%;min-width:535px;display:block}
  #quickScales{max-width:1000px;margin:0 auto;padding:24px 4vw}
  .top a{color:var(--accent);font-weight:600;text-decoration:none}
  .top a:hover{text-decoration:underline}
  h1{font:500 clamp(32px,5vw,46px)/1.1 var(--serif);letter-spacing:-.04em;margin:28px 0 16px}
  .top,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .top{justify-content:space-between;font-size:14px}
  nav{margin-bottom:20px}
  nav a{padding:10px 14px;border:1px solid var(--line);border-radius:5px;text-decoration:none;color:var(--muted)}
  nav a[aria-current],nav a:hover{background:var(--tint);color:var(--text);border-color:var(--accent)}
  section.menu{width:100%;max-width:660px}
  section button{margin-top:16px}
  h3 {font:550 24px/1.18 var(--serif);letter-spacing:-.025em;margin:24px 0 10px}
  .choices {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .caption {display:grid;gap:3px}
  .choices button {display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px;text-align:left;padding:14px;align-content:center;white-space:normal;overflow-wrap:anywhere}
  .choices button:only-child {grid-column:1/-1}
  .choices button:hover,.choices button:focus-visible {border-color:var(--good)}
  small {color:var(--muted);font-size:12px}
  #scaleOptions [hidden]{display:none}
  .filters {display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-top:12px}
  .filters {max-width:450px}
  .filters select {min-width:0;width:100%}
  @media(max-width:640px){nav a{font-size:13px;padding:7px}.top{font-size:12px}.choices {grid-template-columns:1fr}.choices button {padding:4px 10px;font-size:14px}}
</style>
