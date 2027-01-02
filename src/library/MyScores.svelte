<script lang="ts">
  import {onMount} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {endpoint,session,clearSession} from '../sync/community-session.ts';
  import {transport,CommunityError} from '../sync/community-client.ts';
  import {maxMemberScores,maxMemberBytes,validScore,type OwnedScore} from '../sync/score-wire.ts';
  import {searchText} from '../sync/community-catalog.ts';
  import {displaySong} from './song-meta.ts';

  let {token,words}:{token:string;words:string[]}=$props();
  let items=$state.raw<OwnedScore[]>([]),busy=$state(false),error=$state('');
  const controller=new AbortController();
  onMount(()=>{
    void update();
    return ()=>controller.abort();
  });
  async function update(item?:OwnedScore){
    if(busy||item&&!confirm(ui('Remove this public file? Saved copies and separately shared markers will remain.',
      'Öffentliche Datei entfernen? Gespeicherte Kopien und separat veröffentlichte Marker bleiben erhalten.')+'\n'+displaySong(item)))return;
    busy=true;error='';
    try{
      const send=transport(endpoint,token,controller.signal);
      if(item){
        await send('score-withdraw',{version:1,id:item.id});
        items=items.filter(s=>s.id!==item.id);
      }else{
        const data=await send('score-mine',{version:1});
        if(!Array.isArray(data)||data.length>maxMemberScores||!data.every(validScore))throw Error('Invalid publications');
        items=data;
      }
    }catch(e){
      if(controller.signal.aborted)return;
      if(e instanceof CommunityError&&e.status===401)clearSession(token);
      else if(!(e instanceof CommunityError&&e.status===404&&!item))
        error=ui('Could not update shared scores.','Geteilte Partituren konnten nicht aktualisiert werden.');
    }finally{busy=false;}
  }
  export function refresh(){void update();}
</script>
{#if error}<p role="alert">{error}</p>{/if}
{#if items.length}
  <h3>{ui('Shared scores','Geteilte Partituren')} · {items.length}/{maxMemberScores} · {Math.ceil(items.reduce((n,s)=>n+s.bytes,0)/1024)} / {maxMemberBytes/1024} KiB</h3>
  {#each items as item (item.id)}
    {#if words.every(w=>searchText([item.title,item.artist,item.credit,item.videoId,item.scoreId,item.id].join(' ')).includes(w))}
      <article>
        <div><strong>{displaySong(item)}</strong>
          <div>{item.credit} · {item.license} · {Math.ceil(item.bytes/1024)} KiB {item.hidden?ui('· Hidden','· Ausgeblendet'):''}</div>
        </div>
        <button disabled={busy||token!==$session?.token} onclick={()=>update(item)}>{ui('Withdraw score','Partitur zurückziehen')}</button>
      </article>
    {/if}
  {/each}
  <h3>{ui('Sync markers','Synchronisationsmarker')}</h3>
{/if}
<style>
  article{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-top:1px solid var(--line);padding:12px 0;color:var(--muted);font-size:14px;overflow-wrap:anywhere}
  strong{color:var(--text);font-size:16px}
  [role=alert]{color:var(--bad)}
</style>
