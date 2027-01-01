<script lang="ts">
  import ExerciseControls from '../shared/ExerciseControls.svelte';
  import {playerView,actions,pauseMenu,loopRange,songBook} from './practice-state.ts';
  import {tr} from '../i18n/i18n.ts';
  import {ui} from '../progress/profile.ts';
  import {onMount} from 'svelte';
  const pages={play:tr('Play'),practice:ui('Practice','Üben'),edit:tr('Edit')};
  let full=$state(false);
  let autoHidden=$state(false);
  let timer:number;
  function show(){
    if(!full&&!autoHidden)return;
    autoHidden=false;
    clearTimeout(timer);
    if(full)timer=window.setTimeout(()=>autoHidden=true,3200);
  }
  function change(value:keyof typeof pages){
    if(value!=='practice')$loopRange={};
    if(value==='edit')$pauseMenu();
    if(value==='practice'&&document.body.dataset.mode!=='tempo')$actions?.changeMode('tempo');
    $playerView=value;
  }
  function toggle(value:boolean){
    full=value;
    document.body.classList.toggle('immersive',full);
    show();
  }
  async function toggleFullscreen(){
    if(full){
      if(document.fullscreenElement)await document.exitFullscreen();
      toggle(false);
    }else{
      toggle(true);
      try{await document.documentElement.requestFullscreen();}catch{/* Keep the in-page focus view. */}
    }
  }
  onMount(()=>()=>clearTimeout(timer));
  $effect(()=>{document.body.dataset.view=$playerView;});
  $effect(()=>{document.body.classList.toggle('hideTools',autoHidden);});
</script>
<svelte:document onfullscreenchange={()=>toggle(!!document.fullscreenElement)}/>
<svelte:window onpointermove={show} onpointerdown={show} onkeydown={e=>{show();if(e.key==='Escape'&&full)toggle(false)}}/>
{#if $songBook}<button class="viewTab" aria-label={ui('Overview','Übersicht')} onclick={()=> $actions.showOverview()}>← <span>{ui('Overview','Übersicht')}</span></button>{/if}
{#each Object.entries(pages) as [key,title]}
  <button class="viewTab" aria-label={title} title={title} aria-pressed={$playerView===key} onclick={()=>change(key as keyof typeof pages)}>
    {#if key==='edit'}
      <svg class="editIcon" aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
        <path d="M3 13 14 2l4 4L7 17l-5 1zM12 4l4 4"/>
      </svg>
      <span class="editLabel">{title}</span>
    {:else}{title}{/if}
  </button>
{/each}
<ExerciseControls microphone={()=> $actions?.microphone()} restart={()=> $actions?.restart()} disabled={!$actions}>
  {#snippet fullscreen()}
    <button class="full" aria-label={ui('Full screen','Vollbild')} aria-pressed={full} onclick={toggleFullscreen}>{full?'✕':'⛶'}</button>
  {/snippet}
</ExerciseControls>
