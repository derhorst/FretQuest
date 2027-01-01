<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {relatedVideos} from './video-id.ts';
  let {ids,remove,disabled=false}:{ids?:string[];remove?:(id:string)=>void;disabled?:boolean}=$props();
</script>
{#each relatedVideos(ids) as id (id)}
  <div>
    <a href={'https://youtu.be/'+id} target="_blank" rel="noopener noreferrer nofollow ugc">
      YouTube · {id} ↗
    </a>
    {#if remove}
      <button {disabled} onclick={()=>remove?.(id)} aria-label={ui('Remove link','Link entfernen')+' · '+id}>
        {ui('Remove link','Link entfernen')}
      </button>
    {/if}
  </div>
{/each}
<style>
  div{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0}
  a{font-weight:600;color:var(--accent);overflow-wrap:anywhere}
  button{font-size:13px}
</style>
