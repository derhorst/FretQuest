<script lang="ts">
  import {ui} from '../../src/progress/profile.ts';
  import {onDestroy} from 'svelte';
  let active=$state(false);
  function close(){
    active=false;
    document.body.classList.remove('focused');
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  }
  async function toggle(){
    if(active)return close();
    active=true;
    document.body.classList.add('focused');
    try{await document.documentElement.requestFullscreen();}catch{/* In-page focus stays available. */}
  }
  onDestroy(()=>{if(active)close()});
</script>
<svelte:document onfullscreenchange={()=>{if(active&&!document.fullscreenElement)close()}}/>
<svelte:window onkeydown={e=>{if(active&&e.key==='Escape')close()}}/>
<button class="full" aria-pressed={active} onclick={toggle} aria-label={ui('Full screen','Vollbild')}>{active?'✕':'⛶'}</button>
<style>.full{font-size:21px;padding:4px 10px;min-height:38px;min-width:40px}</style>
