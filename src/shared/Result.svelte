<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import type {Snippet} from 'svelte';
  let {hits,errors,detail='',title='',children}:{hits:number;errors:number;detail?:string;title?:string;children?:Snippet}=$props();
</script>
<div class="roundResult" role="status">
  <strong>{title||(errors===0&&hits?ui('Perfect round','Fehlerfreie Runde'):ui('Round complete','Runde beendet'))}</strong>
  <div>{hits} {ui('hits','Treffer')} · {errors} {ui('mistakes','Fehler')}</div>
  {#if children}
    {@render children()}
  {:else}
    <div class="accuracy"><i style:width={100*hits/Math.max(1,hits+errors)+'%'}></i></div>
  {/if}
  {#if detail}<div>{detail}</div>{/if}
</div>
<style>
  .roundResult{padding:18px;border-radius:8px;text-align:center;background:var(--panel);border:1px solid var(--line);color:var(--text);font-size:15px;margin:12px auto;max-width:560px}
  strong{display:block;color:var(--good);font-size:22px;margin-bottom:6px}
  .accuracy{background:var(--line);height:6px;border-radius:8px;overflow:hidden;margin:12px auto;max-width:320px}
  i{display:block;height:100%;background:var(--good)}
</style>
