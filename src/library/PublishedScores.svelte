<script lang="ts">
  import {untrack} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {session} from '../sync/community-session.ts';
  import {CommunityError} from '../sync/community-client.ts';
  import {cloud,cloudError,type Cloud} from './cloud-client.ts';
  import {localCopy} from './cloud-state.ts';
  import {displaySong} from './song-meta.ts';
  import {sourceLink} from './song-sources.ts';
  import type {Song} from './song-store.ts';
  import type {Project} from '../sync/cloud-wire.ts';
  import TabLink from '../sync/TabLink.svelte';

  let {rows,query,refresh}:{rows:Song[];query:string;refresh:()=>Promise<void>}=$props();
  let items=$state.raw<Project[]>([]),family=$state<string>(),page=$state(0),more=$state(false);
  let busy=$state(false),message=$state(''),error=$state(''),admin=$state(false),available=$state(true);
  let client:Cloud;
  $effect(()=>{
    const controller=new AbortController();
    client=cloud($session?.token??'',controller.signal);
    const filter=family?'':query;
    items=[];busy=false;more=admin=false;available=true;
    untrack(()=>void run(api=>load(api,filter)));
    return ()=>controller.abort();
  });
  async function run(task:(api:Cloud)=>Promise<void>){
    if(busy)return;
    const api=client;
    busy=true;message=error='';
    try{await task(api);}
    catch(e){
      if(api.signal.aborted)return;
      if(e instanceof CommunityError&&e.status===501)available=false;
      else error=cloudError(e);
    }
    finally{if(!api.signal.aborted)busy=false;}
  }
  async function load(api:Cloud,filter:string,offset=0){
    const data=await api.list(false,offset,filter,family);
    api.signal.throwIfAborted();
    items=[...new Map([...(offset?items:[]),...data.items].map(p=>[p.id,p])).values()];
    page=offset;more=data.more;admin=!!data.admin;
  }
  function open(p:Project,play:boolean,replace=false){
    if(replace&&!confirm(ui('Use this version’s title, track, sync and sections instead of your local settings?',
      'Titel, Spur, Synchronisation und Abschnitte dieser Version anstelle der lokalen Einstellungen übernehmen?')))return;
    void run(async api=>{
      const {install}=await import('./cloud-projects.ts');
      const song=await install(api,p,rows,replace);
      if(play){location.assign(sourceLink(song)+'&play=1');return;}
      await refresh();
      message=ui('Saved to My songs.','In Meine Songs gespeichert.');
    });
  }
  function vote(p:Project,rating:number){
    void run(async api=>{
      const value=p.vote===rating?0:rating;
      await api.request('vote',{id:p.id,rating:value});
      api.signal.throwIfAborted();
      items=items.map(row=>row.id!==p.id?row:{...p,vote:value,
        up:p.up+Number(value===1)-Number(p.vote===1),down:p.down+Number(value===-1)-Number(p.vote===-1)});
    });
  }
  function report(p:Project,remove=false){
    const reason=prompt(remove?ui('Reason for removal','Grund für das Entfernen'):ui('Why report this score?','Warum meldest du diese Partitur?'))?.trim();
    if(!reason)return;
    if(reason.length>300){error=ui('Use up to 300 characters.','Maximal 300 Zeichen.');return;}
    void run(async api=>{
      await api.request(remove?'moderate':'report',{id:p.id,reason});
      if(remove)await load(api,family?'':query);
      message=remove?ui('Score removed.','Partitur entfernt.'):ui('Report sent.','Meldung gesendet.');
    });
  }
</script>

{#if available}
<section class="cloudList" aria-label={ui('Playable scores','Spielbare Partituren')}>
  <div class="line">
    <h2>{family?ui('Versions & arrangements','Versionen und Arrangements'):ui('Ready to play','Direkt spielen')}</h2>
    {#if family}<button onclick={()=>family=undefined}>← {ui('All scores','Alle Partituren')}</button>{/if}
    <a href="#cloud">{ui('Share a score','Partitur teilen')} →</a>
  </div>
  {#if error}<p role="alert">{error} <button onclick={()=>run(api=>load(api,family?'':query))}>{ui('Retry','Erneut versuchen')}</button></p>{/if}
  {#if busy||message}<p role="status">{message||ui('Loading…','Laden …')}</p>{/if}
  {#if !items.length&&!busy&&!error}
    <p>{ui('No playable scores found. You can also import from the links below.',
      'Keine spielbaren Partituren gefunden. Du kannst auch über die Links unten importieren.')}</p>
  {/if}
  {#each items as p (p.id)}
    {let saved=$derived(localCopy(rows,p))}
    <article>
      <div class="details">
        <h3>{displaySong(p)}</h3>
        <span>{p.label} · v{p.revision} · {p.recording?'YouTube':'MIDI'} · {p.markers} {ui('markers','Marker')}</span>
        <small>{p.credit} · {p.license} · {Math.ceil(p.bytes/1024)} KiB</small>
        <TabLink url={p.url}/>
        <div class="line">
          {#if $session&&!p.mine}
            <button disabled={busy} aria-pressed={p.vote===1} aria-label={ui('Helpful','Hilfreich')} onclick={()=>vote(p,1)}>↑ {p.up}</button>
            <button disabled={busy} aria-pressed={p.vote===-1} aria-label={ui('Not helpful','Nicht hilfreich')} onclick={()=>vote(p,-1)}>↓ {p.down}</button>
            <button disabled={busy} onclick={()=>report(p)}>{ui('Report','Melden')}</button>
          {:else}
            <small>↑ {p.up} ↓ {p.down}</small>
            {#if !$session}<a href="#cloud">{ui('Sign in to vote or report','Zum Bewerten oder Melden anmelden')}</a>{/if}
          {/if}
          {#if admin}<button onclick={()=>report(p,true)}>{ui('Remove score','Partitur entfernen')}</button>{/if}
        </div>
      </div>
      <div class="details">
        <div class="line">
          {#if saved}
            <a class="appAction" href={sourceLink(saved)+'&play=1'}>▶ {ui('Play saved song','Gespeicherten Song spielen')}</a>
            {#if saved.publication?.id!==p.id}
              <button disabled={busy} onclick={()=>open(p,true,true)}>{ui('Use this version','Diese Version übernehmen')}</button>
            {:else}
              <button disabled={busy} onclick={()=>open(p,false)}>{ui('Fill missing settings','Fehlende Einstellungen ergänzen')}</button>
            {/if}
          {:else}
            <button disabled={busy} class="appAction" onclick={()=>open(p,true)}>▶ {ui('Play','Spielen')}</button>
            <button disabled={busy} onclick={()=>open(p,false)}>{ui('Save to My songs','In Meine Songs speichern')}</button>
          {/if}
        </div>
        <div class="line">
          {#if !family}<button onclick={()=>family=p.family}>{ui('Versions & arrangements','Versionen und Arrangements')}</button>{/if}
          <a href={'#alternative='+p.id}>{ui('Add arrangement','Arrangement hinzufügen')}</a>
        </div>
      </div>
    </article>
  {/each}
  {#if more}<button disabled={busy} onclick={()=>run(api=>load(api,family?'':query,page+1))}>{ui('Show more','Mehr anzeigen')}</button>{/if}
</section>
{/if}
