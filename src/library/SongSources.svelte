<script lang="ts">
  import {actions,libraryStatus,trackChoices,selectedTrack,videoFormOpen,songCapo,capoLocked} from '../playback/practice-state.ts';
  import {analyzing,repeatStatus} from '../sync/repeat-panel.ts';
  import CapoSelect from './CapoSelect.svelte';
  import {tr} from '../i18n/i18n.ts';
  let video:HTMLInputElement;
  $effect(()=>{if($videoFormOpen)video.focus();});
  function choose(input:HTMLInputElement,recording=false){
    const file=input.files?.[0];
    input.value='';
    if(!file || !$actions)return;
    if(recording)void $actions.selectAudio(file);
    else void $actions.loadFile(file);
  }
</script>
<div class="songOnly sources controls">
  <label class="file" title="You can also drop the score and recording together on the player.">Open score<input id="file" disabled={!$actions} onchange={e=>choose(e.currentTarget)} type="file" /></label>
  <label class="file">Open recording<input id="recording" disabled={!$actions} onchange={e=>choose(e.currentTarget,true)} type="file" accept=".mp3,.ogg,.oga,.flac,.wav,.opus,audio/*" /></label>
  <button id="youtubeToggle" aria-expanded={$videoFormOpen} onclick={()=> $videoFormOpen=!$videoFormOpen} aria-controls="youtubeForm">YouTube</button>
  <label class="songOnly">Track<select id="track" value={$selectedTrack} onchange={e=>$actions.changeTrack(Number(e.currentTarget.value))}>
    {#each $trackChoices as track}
      <option value={track.index} disabled={!track.playable}>{track.name}{track.playable?'':tr(' (no tab)')}</option>
    {/each}
  </select></label>
  {#if $songCapo}
    <CapoSelect id="playerCapo" automatic={$songCapo.automatic} override={$songCapo.override}
      disabled={!$actions || $analyzing || $capoLocked || $repeatStatus.mode!=='idle'} change={fret=>$actions.changeCapo(fret)}/>
  {/if}
  <button id="example" onclick={()=> $actions?.loadExample()}>Load example</button>
  <span id="libraryStatus" role="status">{$libraryStatus}</span>
</div>
<form class="controls" id="youtubeForm" hidden={!$videoFormOpen} onsubmit={e=>{e.preventDefault();$actions?.loadVideo(video.value);}}>
  <input type="url" required id="youtubeUrl" bind:this={video} aria-label="YouTube link" placeholder="https://www.youtube.com/watch?v=…">
  <button class="primary">Load video</button>
  <span class="sub">Loading connects to YouTube.</span>
</form>
