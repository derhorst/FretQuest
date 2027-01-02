<script lang="ts">
  import {onMount} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {catalogPage,catalogQuery,queryLimit,sourceLabel,terms,type CatalogSong,type CatalogPage} from '../sync/community-catalog.ts';
  import {CommunityError,transport} from '../sync/community-client.ts';
  import {endpoint} from '../sync/community-session.ts';
  import {feedbackText} from '../sync/community-labels.ts';
  import TabLink from '../sync/TabLink.svelte';
  import {displaySong} from './song-meta.ts';
  import {sourceLink,savedScore} from './song-sources.ts';
  import {synced} from './song-stats.ts';
  import {selectedVideo,tabInfo} from '../studio/tab-import.ts';
  import type {SharedScore} from '../sync/score-wire.ts';
  import {libraryScore} from '../studio/community-import.ts';
  import type {Song} from './song-store.ts';

  let {songs,choose,refresh,lastQuery=$bindable('')}:{
    songs:Song[];refresh:()=>Promise<void>;choose:(item:CatalogSong)=>void;lastQuery?:string;
  }=$props();
  let query=$state(''),busy=$state(false),error=$state('');
  let results=$state.raw<CatalogPage & {query:string;page:number}>();
  let unavailable=$state(false);
  let pending:AbortController|undefined;
  let importing=$state(''),failed=$state('');
  const entries=$derived([
    ...(results?.scores??[]).map(shared=>({id:shared.id,item:undefined,shared})),
    ...(results?.items??[]).map(item=>({id:item.id,item,shared:item.shared}))
  ]);
  const matches=$derived(query.trim()===results?.query);
  function cancel(){
    pending?.abort();
    pending=undefined;
    busy=false;
    importing=failed=error='';
    unavailable=false;
  }
  onMount(()=>{
    query=lastQuery;
    void search();
    return cancel;
  });
  function revisit(){
    // Only reissue a submitted search. Never send text still being edited.
    if(!document.hidden&&!pending&&query.trim()===lastQuery)void search();
  }
  async function install(shared:SharedScore,video:string|undefined,item?:CatalogSong){
    if(pending)return;
    const controller=pending=new AbortController();
    const id=importing=item?.id??shared.id;
    failed='';
    try{
      const {installScore}=await import('./install-score.ts');
      await installScore(endpoint,controller.signal,songs,shared,video,item);
      if(!controller.signal.aborted)await refresh();
    }catch(e){
      if(controller.signal.aborted)return;
      if(e instanceof CommunityError&&(e.status===404||e.status===410)){
        // A withdrawal can race with a click. Refresh the whole result so a
        // still-public marker contribution can fall back to manual import.
        void search(0,true);
      }else failed=id;
    }finally{
      if(pending===controller){pending=undefined;importing='';}
    }
  }
  async function search(page=0,withdrawn=false){
    cancel();
    unavailable=withdrawn;
    if(!page)results=undefined;
    const text=query.trim(),words=terms(text);
    if((text&&!words.length)||words.length>16){
      error=ui('Enter 1 to 16 search terms.','Gib 1 bis 16 Suchbegriffe ein.');
      return;
    }
    const controller=pending=new AbortController();
    busy=true;
    try{
      const data=await transport(endpoint,'',controller.signal)('search',{version:1,query:catalogQuery(text),page});
      if(controller.signal.aborted)return;
      const {items,more,scores=[]}=catalogPage(data);
      const files=page&&results?[...results.scores??[],...scores]:scores;
      const rows=page&&results?[...results.items,...items]:items;
      lastQuery=text;
      results={query:text,page,more,scores:[...new Map(files.map(s=>[s.id,s])).values()],items:[...new Map(rows.map(row=>[row.id,row])).values()]};
    }catch(e){
      if(!controller.signal.aborted)error=e instanceof CommunityError&&e.status===429
        ?ui('Too many searches. Please try again later.','Zu viele Suchanfragen. Versuche es später erneut.')
        :ui('Community search is unavailable. Try again or import a file.','Community-Suche nicht erreichbar. Versuche es erneut oder importiere eine Datei.');
    }finally{if(pending===controller){pending=undefined;busy=false;}}
  }
</script>

<svelte:document onvisibilitychange={revisit}/>
<svelte:window onpageshow={event=>{if(event.persisted)revisit()}}/>
<section aria-label={ui('Community songs','Community-Songs')}>
  <form role="search" onsubmit={e=>{e.preventDefault();void search()}}>
    <input type="search" aria-label={ui('Search community songs','Community-Songs suchen')} maxlength={queryLimit}
      placeholder={ui('Title, artist, tab link or YouTube…','Titel, Interpret, Tab-Link oder YouTube…')}
      bind:value={query} oninput={cancel}/>
    <button class="appAction" disabled={busy}>{ui('Search','Suchen')}</button>
    {#if query||results?.query}
      <button type="button" onclick={()=>{query='';void search()}}>{ui('Show all','Alle anzeigen')}</button>
    {/if}
  </form>
  <p>{ui('Save shared scores in one click. For link-only entries, import your own tab.',
    'Speichere geteilte Partituren mit einem Klick. Bei reinen Links importierst du deinen eigenen Tab.')}
    {#if songs.length}
      <a href="#saved">{ui('Share from Saved songs','Gespeicherte Songs teilen')}</a>
    {:else}
      <a href="#add">{ui('Add your own score','Eigene Partitur hinzufügen')}</a>
    {/if}
  </p>
  {#if unavailable}
    <p role="status">{ui('This score is no longer shared. Your saved songs are unchanged.',
      'Diese Partitur wird nicht mehr geteilt. Deine gespeicherten Songs bleiben erhalten.')}</p>
  {/if}
  {#if busy}<p role="status">{ui('Searching…','Suche …')}</p>{/if}
  {#if error}<p role="alert">{error} <a href="#add">{ui('Import files','Dateien importieren')} →</a></p>{/if}
  {#if matches&&results}
    {#if !entries.length&&!busy&&!error&&!unavailable}
      <p role="status">{results.query?ui('No matching songs. Try fewer words.','Keine passenden Songs. Versuche es mit weniger Suchbegriffen.'):
        ui('No songs with public names or links yet.','Noch keine Songs mit öffentlichen Namen oder Links.')}
        <a href="#contributions">{ui('My contributions','Meine Beiträge')} →</a>
      </p>
    {/if}
    {#each entries as {item,shared,id} (id)}
      {let song=$derived(item&&libraryScore(songs,item))}
      {let video=$derived((item&&selectedVideo(item,results?.query))??shared?.videoId)}
      {let saved=$derived(shared?savedScore(songs,shared,video):song?.backing?song:undefined)}
      {let info=$derived(shared??item?.listing??song??tabInfo(item?.tabUrl))}
      <article>
        <div class="info">
          <h2>{info?displaySong(info):item?sourceLabel(item):''}</h2>
          <div class="meta">
            {#if shared}
              <b>{ui('Shared score','Geteilte Partitur')}</b>
              <span>{shared.credit} · {shared.license} · {Math.ceil(shared.bytes/1024)} KiB</span>
            {/if}
            {#if item}
              <span>{Math.floor(item.duration/60)}:{String(Math.floor(item.duration)%60).padStart(2,'0')}</span>
              <span>{feedbackText(item)}</span>
            {/if}
            {#if saved}<b>{ui('In your library','In deiner Bibliothek')}</b>
            {:else if song}<b>{ui('Score available','Partitur vorhanden')}</b>{/if}
          </div>
          <TabLink url={item?.tabUrl}/>
          {#if shared?.url!==item?.tabUrl}<TabLink url={shared?.url}/>{/if}
          {#if video}
            <a href={'https://youtu.be/'+video} target="_blank" rel="noopener noreferrer nofollow ugc">YouTube · {video} ↗</a>
          {:else if item}
            <span>{ui('Local recording','Lokale Aufnahme')}</span>
          {/if}
          {#if item?.videoIds?.length}
            · {item.videoIds.length} {item.videoIds.length===1?ui('linked video','verknüpftes Video'):ui('linked videos','verknüpfte Videos')}
          {/if}
          {#if failed===id}
            <p role="alert">{ui('Import failed. Refresh the search or import manually.',
              'Import fehlgeschlagen. Aktualisiere die Suche oder importiere manuell.')}</p>
          {/if}
        </div>
        <div class="actions">
          {#if saved}
            <a href={sourceLink(saved)}>{ui('Open song','Song öffnen')}</a>
          {:else if shared}
            <button class="appAction" disabled={busy||!!importing} onclick={()=>install(shared,video,item)}>
              {importing===id?ui('Importing…','Importiere …'):ui('Save to My songs','In Meine Songs speichern')}
            </button>
          {/if}
          {#if item}
            {#if !shared&&(!song?.backing||!synced(song))}
              <button onclick={()=>choose(item)}>{song?.backing?ui('Import markers','Marker importieren'):ui('Import','Importieren')} →</button>
            {:else if shared||item.videoIds?.length}
              <button disabled={!!importing} onclick={()=>choose(item)}>{shared?ui('Import options','Importoptionen'):ui('More videos','Weitere Videos')} →</button>
            {/if}
          {/if}
        </div>
      </article>
    {/each}
    {#if results.more}
      <button disabled={busy} onclick={()=>void search((results?.page??0)+1)}>{ui('Show more','Mehr anzeigen')}</button>
    {/if}
  {/if}
</section>
<style>
  form,article,.meta,.actions{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}
  form{margin-top:20px;gap:8px}
  input{flex:1 1 270px;min-width:0;font:400 16px var(--sans)}
  p,article{font-size:14px;color:var(--muted)}
  [role=alert]{color:var(--bad)}
  article{justify-content:space-between;margin:12px 0;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px 18px}
  .info{min-width:0;flex:1 1 360px;overflow-wrap:anywhere}
  h2{color:var(--text);font:650 18px/1.3 var(--sans);text-transform:none;letter-spacing:normal;margin:0 0 5px}
  p a{display:inline-block}
  a{font-weight:600;color:var(--accent)}
  b{color:var(--good)}
  @media(max-width:540px){form input{flex-basis:100%}.actions{width:100%;justify-content:flex-end}}
</style>
