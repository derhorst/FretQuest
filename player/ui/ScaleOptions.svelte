<script lang="ts">
  import {untrack} from 'svelte';
  import {tr} from '../src/i18n.ts';
  import {roots,scales} from '../src/scales.ts';
  import {loadExercise,nextRoot} from '../src/scale-panel.ts';
  import {gridSelection,type Variant} from '../src/scale-grid.ts';
  import {actions,pauseMenu} from '../src/practice-state.ts';

  const directions:Record<string,string>={both:'Up and down',up:'Ascending',down:'Descending'};
  let root=$state(0),name=$state('Major'),octaves=$state(1),direction=$state('both');
  let bpm=$state(50),goal=$state(160),step=$state(5);
  let section=$state(false),first=$state(1),last=$state(4),passes=$state(2);
  let fullDirection='both';
  const count=$derived((scales.get(name)?.length??7)*octaves+1);
  const low=$derived(Math.min(first,count-1));
  const high=$derived(Math.min(Math.max(low+1,last),count));
  const segment=$derived(section?{first:low,last:high,passes}:undefined);

  function clamp(n:number,min:number,max:number,fallback:number){
    return Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):fallback;
  }
  function refresh(fromGrid=false){
    bpm=clamp(bpm,30,240,50);
    goal=Math.max(bpm,clamp(goal,30,240,160));
    step=clamp(step,1,210,5);
    first=low;
    last=high;
    $loadExercise?.({root,name,octaves,direction,bpm,goal,step,segment},fromGrid);
  }
  function choose(index:number,scale:string,v:Variant){
    (document.getElementById('records') as HTMLDialogElement).close();
    root=index;
    name=scale;
    octaves=v.octaves;
    direction=v.direction;
    section=!!v.segment;
    if(v.segment)({first,last,passes}=v.segment);
    refresh(true);
  }
  export function showRecords(){
    $pauseMenu();
    gridSelection.set({current:{octaves,direction,segment},start:choose});
    (document.getElementById('records') as HTMLDialogElement).showModal();
  }
  export function label(){
    const part=segment?' · '+low+'–'+high+' × '+passes:'';
    return roots[root]+' · '+tr(name)+' · '+octaves+tr(' oct. ')+tr(directions[direction])+part;
  }
  $effect(()=>{
    if(!$loadExercise)return;
    untrack(()=>{
      refresh();
      nextRoot.set(()=>{root=(root+1)%roots.length;refresh();});
      if(location.hash==='#records')showRecords();
    });
  });
</script>
<dialog id="exercise" class="menu" aria-labelledby="exerciseTitle">
  <form method="dialog"><button>Done</button></form>
  <h2 id="exerciseTitle">Customize exercise</h2>
  <div class="controls" id="scaleOptions" onchange={()=>refresh()}>
    <label>Root note<select id="rootNote" bind:value={root}>
      {#each roots as note,i}<option value={i}>{note}</option>{/each}
    </select></label>
    <label>Scale<select id="scaleName" bind:value={name}>
      {#each [...scales.keys()] as scale}<option value={scale}>{tr(scale)}</option>{/each}
    </select></label>
    <label>Range<select id="octaves" bind:value={octaves}>
      <option value={1}>1 octave</option><option value={2}>2 octaves</option>
    </select></label>
    <label>Direction<select id="direction" bind:value={direction}>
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
      <label>From degree<select id="partFirst" bind:value={first}>
        {#each Array(count-1) as _,i}<option value={i+1}>{i+1}</option>{/each}
      </select></label>
      <label>To degree<select id="partLast" bind:value={last}>
        {#each Array(count-low) as _,i}<option value={low+i+1}>{low+i+1}</option>{/each}
      </select></label>
      <label>Repetitions<select id="passes" bind:value={passes}>
        {#each [1,2,3,4,6,8] as n}<option value={n}>{n}</option>{/each}
      </select></label>
    </div>
  </div>
  <div class="tempoOnly"><label class="check"><input type="checkbox" id="adaptive" onchange={()=> $actions?.adaptive()} checked> Increase after 2 perfect rounds</label></div>
  <p class="sub">Changes reload the exercise immediately.</p>
  <a class="home" href="./"><span aria-hidden="true">←</span> Main menu</a>
</dialog>
