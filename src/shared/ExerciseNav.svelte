<script lang="ts">
  import type {ComponentProps} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import ExerciseControls from './ExerciseControls.svelte';
  let {title,back,hidden=false,...controls}:ComponentProps<typeof ExerciseControls>&{
    title:string;
    back?:()=>void;
    hidden?:boolean;
  }=$props();
</script>

<nav {hidden} aria-label={title} class="exerciseNav">
  {#if back}
    <button id="back" class="exerciseBack" onclick={back}>← {title}</button>
  {:else}
    <strong>{title}</strong>
  {/if}
  <ExerciseControls {...controls}/>
</nav>
{#if !hidden&&controls.paused}
  <p role="status">{ui('Paused · Press ▶ to resume','Pausiert · Mit ▶ fortsetzen')}</p>
{/if}

<style>
  nav{box-sizing:border-box;min-height:var(--exercise-nav-height);width:var(--page-width);margin:auto;position:sticky;top:var(--shell-height);
    display:flex;align-items:center;gap:6px;z-index:4;background:var(--bg);
    border-bottom:1px solid var(--line);padding-block:7px}
  nav[hidden]{display:none}
  p{box-sizing:border-box;width:var(--page-width);margin:10px auto 0;color:var(--accent);background:var(--tint);
    padding:10px;text-align:center;border-radius:var(--radius);font-weight:650}
  nav strong{min-width:0;font:var(--section-title);letter-spacing:-.035em}
  @media(max-width:680px){nav strong{font:650 15px/1.3 var(--sans);letter-spacing:-.01em}}
</style>
