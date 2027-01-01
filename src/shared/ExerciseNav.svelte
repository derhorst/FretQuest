<script lang="ts">
  import {tr} from '../i18n/i18n.ts';
  import MicButton from './MicButton.svelte';

  let {title,hidden=false,restart,newRound,pause,paused=false,microphone}:{
    title:string;
    hidden?:boolean;
    restart?:()=>void;
    newRound?:()=>void;
    pause?:()=>void;
    paused?:boolean;
    microphone:()=>void;
  }=$props();
</script>

<nav {hidden} aria-label={title}>
  <strong>{title}</strong>
  {#if restart||newRound}
    <button type="button" id="restart" onclick={restart??newRound}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>
      </svg>
      {restart?tr('Restart'):tr('New round')}
    </button>
  {/if}
  {#if pause}
    <button type="button" onclick={pause} aria-label={paused?tr('Play'):tr('Pause')}>{paused?'▶':'Ⅱ'}</button>
  {/if}
  <MicButton toggle={microphone}/>
</nav>

<style>
  nav{box-sizing:border-box;width:var(--page-width);margin:auto;position:sticky;top:var(--shell-height);
    display:flex;align-items:center;gap:8px;flex-wrap:wrap;z-index:3;background:var(--bg);
    border-bottom:1px solid var(--line);padding-block:10px}
  nav[hidden]{display:none}
  nav strong{display:block;margin-inline-end:auto;font:var(--section-title);letter-spacing:-.035em}
  @media(max-width:680px){nav strong{font:650 15px/1.3 var(--sans);letter-spacing:-.01em}}
  button{min-width:40px;min-height:38px;padding:6px 10px}
  #restart{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:600}
  @media(max-width:420px){
    nav{gap:5px}
    strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
    #restart{padding-inline:7px}
    #restart svg{display:none}
  }
</style>
