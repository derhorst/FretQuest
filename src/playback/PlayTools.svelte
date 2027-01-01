<script lang="ts">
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
  async function fullscreen(){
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
  <button class="viewTab" aria-pressed={$playerView===key} onclick={()=>change(key as keyof typeof pages)}>{title}</button>
{/each}
<button class="full" aria-label={ui('Full screen','Vollbild')} aria-pressed={full} onclick={fullscreen}>{full?'✕':'⛶'}</button>
