<script lang="ts">
  import PublishedScores from './PublishedScores.svelte';
  import {onMount} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {catalogPage,catalogQuery,queryLimit,sourceLabel,terms,type CatalogSong,type CatalogPage} from '../sync/community-catalog.ts';
  import {CommunityError,transport} from '../sync/community-client.ts';
  import {endpoint} from '../sync/community-session.ts';
  import {feedbackText} from '../sync/community-labels.ts';
  import TabLink from '../sync/TabLink.svelte';
  import {displaySong} from './song-meta.ts';
  import {sourceLink} from './song-sources.ts';
  import {synced} from './song-stats.ts';
  import {tabInfo} from '../studio/tab-import.ts';
  import {libraryScore} from '../studio/community-import.ts';
  import type {Song} from './song-store.ts';

  let {songs,choose,refresh,results=$bindable()}:{
    songs:Song[];refresh:()=>Promise<void>;choose:(item:CatalogSong)=>void;results?:(CatalogPage & {query:string;page:number});
  }=$props();
  let submitted=$state<string>();
  let query=$state(''),busy=$state(false),error=$state('');
  let pending:AbortController|undefined;
  const matches=$derived(query.trim()===results?.query);
  function cancel(){
    pending?.abort();
    pending=undefined;
    busy=false;
    error='';
  }
  onMount(()=>{
    if(results)submitted=query=results.query;
    else void search();
    return cancel;
  });
  async function search(page=0){
    cancel();
    const text=query.trim(),words=terms(text);
    if((text&&!words.length)||words.length>16){
      error=ui('Enter 1 to 16 search terms.','Gib 1 bis 16 Suchbegriffe ein.');
      return;
    }
    submitted=catalogQuery(text);
    const controller=pending=new AbortController();
    busy=true;
    try{
      const data=await transport(endpoint,'',controller.signal)('search',{version:1,query:catalogQuery(text),page});
      if(controller.signal.aborted)return;
      const {items,more}=catalogPage(data);
      const rows=page&&results?[...results.items,...items]:items;
      results={query:text,page,more,items:[...new Map(rows.map(row=>[row.id,row])).values()]};
    }catch(e){
      if(!controller.signal.aborted)error=e instanceof CommunityError&&e.status===429
        ?ui('Too many searches. Please try again later.','Zu viele Suchanfragen. Versuche es später erneut.')
        :ui('Community search is unavailable. Try again or import a file.','Community-Suche nicht erreichbar. Versuche es erneut oder importiere eine Datei.');
    }finally{if(pending===controller){pending=undefined;busy=false;}}
  }
</script>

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
  {#if submitted!==undefined}
    {#key submitted}<PublishedScores rows={songs} query={submitted} {refresh}/>{/key}
  {/if}
  <h2>{ui('Tab links & sync markers','Tab-Links und Synchronisationsmarker')}</h2>
  <p>{ui('Find shared tab links and sync markers. Bring your own score and any local recording.',
    'Finde geteilte Tab-Links und Synchronisationsmarker. Für den Import brauchst du deine eigene Partitur und gegebenenfalls die Aufnahme.')}</p>
  {#if busy}<p role="status">{ui('Searching…','Suche …')}</p>{/if}
  {#if error}<p role="alert">{error} <a href="#add">{ui('Import files','Dateien importieren')} →</a></p>{/if}
  {#if matches&&results}
    {#if !results.items.length&&!busy&&!error}
      <p role="status">{results.query?ui('No matching links. Try fewer words.','Keine passenden Links. Versuche es mit weniger Suchbegriffen.'):
        ui('No shared links or timing markers yet.','Noch keine geteilten Links oder Marker.')}
        <a href="#contributions">{ui('My contributions','Meine Beiträge')} →</a>
      </p>
    {/if}
    {#each results.items as item (item.id)}
      {let song=$derived(libraryScore(songs,item))}
      {let original=$derived(item.recordingId.startsWith('youtube.')?item.recordingId.slice(8):'')}
      {let saved=$derived(song?.backing)}
      {let info=$derived(item.listing??song??tabInfo(item.tabUrl))}
      <article>
        <div class="info">
          <h2>{info?displaySong(info):sourceLabel(item)}</h2>
          <div class="meta">
            <span>{Math.floor(item.duration/60)}:{String(Math.floor(item.duration)%60).padStart(2,'0')}</span>
            <span>{feedbackText(item)}</span>
            {#if song}<b>{saved?ui('In your library','In deiner Bibliothek'):ui('Score available','Partitur vorhanden')}</b>{/if}
          </div>
          <TabLink url={item.tabUrl}/>
          {#if original}
            <a href={'https://youtu.be/'+original} target="_blank" rel="noopener noreferrer nofollow ugc">YouTube · {original} ↗</a>
          {:else}
            <span>{ui('Local recording','Lokale Aufnahme')}</span>
          {/if}
          {#if item.videoIds?.length}
            · {item.videoIds.length} {item.videoIds.length===1?ui('linked video','verknüpftes Video'):ui('linked videos','verknüpfte Videos')}
          {/if}
        </div>
        <div class="actions">
          {#if saved&&song}
            <a href={sourceLink(song)}>{ui('Open song','Song öffnen')}</a>
          {/if}
          {#if !saved||!song||!synced(song)}
            <button onclick={()=>choose(item)}>{saved?ui('Import markers','Marker importieren'):ui('Import','Importieren')} →</button>
          {:else if item.videoIds?.length}
            <button onclick={()=>choose(item)}>{ui('More videos','Weitere Videos')} →</button>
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
  a{font-weight:600;color:var(--accent)}
  b{color:var(--good)}
  @media(max-width:540px){form input{flex-basis:100%}.actions{width:100%;justify-content:flex-end}}
</style>
