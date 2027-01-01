<script lang="ts">
  import type {Snippet} from 'svelte';
  import {tr} from '../i18n/i18n.ts';
  import {ui} from '../progress/profile.ts';
  import Focus from './Focus.svelte';
  import MicButton from './MicButton.svelte';

  let {restart,pause,paused=false,microphone,disabled=false,fullscreen}:{
    restart?:()=>void;
    pause?:()=>void;
    paused?:boolean;
    microphone:()=>void;
    disabled?:boolean;
    fullscreen?:Snippet;
  }=$props();
  const playLabel=$derived(paused?ui('Resume','Fortsetzen'):tr('Pause'));
</script>

<div class="exerciseControls">
  {#if restart}
    <button type="button" id="restart" {disabled} onclick={restart} aria-label={tr('Restart')} title={tr('Restart')}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>
      </svg>
      <span>{tr('Restart')}</span>
    </button>
  {/if}
  {#if pause}
    <button type="button" class={{resume:paused}} onclick={pause} title={playLabel} aria-label={playLabel}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d={paused?'M3 1L15 8L3 15Z':'M3 2h3.5v12H3zM10 2h3.5v12H10z'}/>
      </svg>
      <span>{playLabel}</span>
    </button>
  {/if}
  {#if fullscreen}{@render fullscreen()}{:else}<Focus/>{/if}
  <MicButton toggle={microphone} {disabled}/>
</div>

<style>
  .exerciseControls{position:relative;margin-left:auto;display:flex;align-items:center;gap:6px;flex:none}
  .exerciseControls :global(button){
    display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:38px;min-height:38px;
    box-sizing:border-box;padding:6px 10px;background:var(--panel);color:var(--text);border:1px solid var(--line);
    border-radius:var(--control-radius);font:600 14px/1.35 var(--sans);cursor:pointer
  }
  .exerciseControls :global(button.full){font-size:20px;line-height:1;padding:5px}
  .exerciseControls :global(button:enabled:hover){border-color:var(--accent);color:var(--text)}
  .exerciseControls button.resume{background:var(--brass);color:var(--black);border-color:transparent}
  .exerciseControls button.resume:hover{background:var(--brass-hover);color:var(--black)}
  @media(max-width:850px){
    .exerciseControls{gap:4px}
    .exerciseControls button{padding-inline:6px}
    button span{display:none}
  }
  @media(max-width:370px){
    .exerciseControls :global(button){min-width:34px}
    .exerciseControls{gap:3px}
  }
</style>
