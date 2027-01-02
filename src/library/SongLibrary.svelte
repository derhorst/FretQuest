<script lang="ts">
  import PageHeader from '../shared/PageHeader.svelte';
  import {tr} from '../i18n/i18n.ts';
  import {ui,forgetActivity} from '../progress/profile.ts';
  import {songStats,updateSong,synced} from './song-stats.ts';
  import {initRecords} from '../progress/shared.ts';
  import {onMount} from 'svelte';
  import {displaySong} from './song-meta.ts';
  import {listSongs,removeSong,selectSource,songKey,type Song,type Backing} from './song-store.ts';
  import {sources} from './song-sources.ts';
  import StarterSongs from './StarterSongs.svelte';
  import {starters} from './starter-songs.ts';
  import SongForm from './SongForm.svelte';
  import AddYouTube from './AddYouTube.svelte';
  import CommunitySongs from './CommunitySongs.svelte';
  import {libraryScore} from '../studio/community-import.ts';
  import {selectedVideo,type TabChoice} from '../studio/tab-import.ts';
  import type {CatalogPage,CatalogSong} from '../sync/community-catalog.ts';
  import Contributions from './Contributions.svelte';
  import {endpoint} from '../sync/community-session.ts';

  import {mountDrop} from './file-drop.ts';
  let dropped=$state.raw<File[]>([]);
  let hash=$state(location.hash);
  const studio=$derived(/^#(add$|import$|paste$|create$|arrange=|export=)/.test(hash));
  let form=$state<SongForm>()!;
  let video=$state<AddYouTube>()!;
  let rows=$state.raw<Song[]>([]);
  let message=$state(tr('Loading library…'));
  let revision=0;
  let ready=$state(false);
  const showStarters=$derived(hash==='#starters'||(!hash&&ready&&!rows.length));
  const showCloud=$derived(!!endpoint&&/^#(cloud($|=)|alternative=)/.test(hash));
  const showCommunity=$derived(!!endpoint&&hash==='#community');
  let results=$state.raw<CatalogPage & {query:string;page:number}>();
  let choice=$state.raw<TabChoice>();
  function choose(item:CatalogSong){
    const query=hash==='#community'?results?.query:'';
    const saved=libraryScore(rows,item);
    const moreVideos=!!(saved&&synced(saved)&&item.videoIds?.length);
    const video=saved?.backing?.kind==='local'&&!moreVideos?undefined:selectedVideo(item,query,moreVideos);
    importSource({source:item,origin:hash,video});
  }
  function importSource(selection:TabChoice){
    dropped=[];
    choice=selection;
    location.hash='#import';
  }
  const showContributions=$derived(!!endpoint&&hash==='#contributions');

  let query=$state(''),sort=$state('last'),favorites=$state(false),tuning=$state(''),capo=$state('');
  const tunings=$derived([...new Set(rows.map(s=>s.details?.tuning).filter(Boolean))]);
  const capos=$derived([...new Set(rows.flatMap(s=>s.details?[s.details.capo]:[]))].sort((a,b)=>a-b));
  const filtered=$derived(rows.map(song=>({song,...songStats(song.key),synced:synced(song)}))
    .filter(r=>(!favorites||r.favorite)&&(!tuning||r.song.details?.tuning===tuning)&&
      (!capo||String(r.song.details?.capo)===capo)&&
      (displaySong(r.song)+' '+r.song.name).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .sort((a,b)=>sort==='title'?a.song.title.localeCompare(b.song.title):
      sort==='best'?b.best-a.best:sort==='added'?b.song.updated-a.song.updated:b.last-a.last));
  function favorite(song:Song,value:boolean){
    updateSong(song.key,{favorite:value});rows=[...rows];
  }
  onMount(()=>{
    void initRecords().then(refresh);
    return mountDrop(undefined,files=>{
      const importing=hash==='#add'||hash==='#paste'||hash==='#import';
      if(studio&&!importing&&!confirm(ui('Switch to file import?','Zum Dateiimport wechseln?')))return;
      dropped=files;
      if(!importing)location.hash='#add';
    });
  });
  const player=(song:Song)=>'practice.html?song='+encodeURIComponent(song.key);

  let menu=$state<{key:string;trigger:HTMLButtonElement;above:boolean}>();
  const more=ui('More actions','Weitere Aktionen');
  function toggleMenu(key:string,trigger:HTMLButtonElement){
    const rect=trigger.getBoundingClientRect();
    menu=menu?.key===key?undefined:{key,trigger,above:innerHeight-rect.bottom<300&&rect.top>300};
  }
  function dismissOutside(event:Event){
    if(menu&&event.target instanceof Node&&!menu.trigger.parentElement?.contains(event.target))menu=undefined;
  }
  function closeMenu(){
    menu?.trigger.focus({preventScroll:true});
    menu=undefined;
  }

  async function refresh(){
    const id=++revision;
    try{
      const data=await listSongs();
      if(id!==revision)return;
      rows=data;
      message=data.length?'':tr('No saved songs yet. Add your first score.');
    }catch{if(id===revision)message=tr('Library unavailable. Check storage and connection.');}
    finally{if(id===revision)ready=true;}
  }

  async function remove(song:Song){
    if(!confirm('„'+song.title+tr('” from “My songs”? Original files and markers will be kept.')))return;
    try{
      await removeSong(song);
      forgetActivity(player(song));
      await refresh();
    }catch{message=tr('Removal failed.');}
  }

  let switching=$state('');
  async function switchSource(song:Song,key:string){
    switching=song.key;
    try{
      await selectSource(song,key);
      await refresh();
    }catch{message=tr('Save failed. Check storage and connection.');}
    finally{switching='';}
  }
  function source(backing?:Backing){
    return !backing?tr('No recording'):backing.kind==='youtube'?'YouTube · '+backing.id:backing.name;
  }
  function navigate(){
    menu=undefined;
    hash=location.hash;
    if(hash!=='#import')choice=undefined;
    if(hash!=='#add')dropped=[];
    // Returning from import keeps the search. Editing a contribution can
    // change the public results, so refresh on the next visit.
    if(showContributions||hash==='#admin')results=undefined;
    if(!studio)void refresh();
    window.scrollTo(0,0);
  }
</script>

<svelte:window onhashchange={navigate} onpageshow={event=>{if(event.persisted)void refresh();}}
  onpointerdown={dismissOutside} onfocusin={dismissOutside} onkeydown={e=>{if(menu&&e.key==='Escape')closeMenu()}}/>
{#if endpoint&&hash==='#admin'}
  {#await import('./Administration.svelte')}
    <main>{tr('Loading…')}</main>
  {:then module}
    <main class="pageFrame"><module.default/></main>
  {:catch}
    <main role="alert">{ui('Could not load administration.','Verwaltung konnte nicht geladen werden.')}</main>
  {/await}
{:else if studio}
  {#if ready}
    {#await import('../studio/Studio.svelte')}
      <main>{tr('Loading…')}</main>
    {:then module}
      {#key hash}<module.default {rows} {hash} {dropped} {refresh} {choice} {importSource}/>{/key}
    {:catch error}
      <main role="alert">{String(error)}</main>
    {/await}
  {/if}
{:else}
<SongForm bind:this={form} done={refresh}/>
<AddYouTube bind:this={video} {refresh}/>
<main class="pageFrame" id="library">
  <PageHeader title={tr('My songs')} eyebrow={ui('Library','Bibliothek')}>
    {#snippet action()}
      <button class="appAction" id="addSong" onclick={()=>location.hash='#add'}>+ {tr('Add song')}</button>
    {/snippet}
  </PageHeader>
  <div class="pageBody">
  <nav class="sectionTabs" aria-label={ui('Collections','Sammlungen')}>
    <a href="#saved" aria-current={!showStarters&&!showContributions&&!showCommunity&&!showCloud?'page':undefined}>{ui('Saved songs','Gespeichert')} <span>{rows.length}</span></a>
    <a href="#starters" aria-current={showStarters?'page':undefined}>{ui('Starter Songs','Starter-Songs')} <span>{starters.length}</span></a>
    {#if endpoint}<a href="#community" aria-current={showCommunity?'page':undefined}>{ui('Community','Community')}</a>
      <a href="#cloud" aria-current={showCloud?'page':undefined}>{ui('Cloud library','Cloud-Bibliothek')}</a>
      <a href="#contributions" aria-current={showContributions?'page':undefined}>{ui('My contributions','Meine Beiträge')}</a>{/if}
  </nav>
  {#if showCloud}
    {#await import('./CloudLibrary.svelte')}
      <p>{tr('Loading…')}</p>
    {:then module}
      {#key hash}<module.default {rows} {hash} {refresh}/>{/key}
    {:catch}
      <p role="alert">{ui('Could not load cloud library.','Cloud-Bibliothek konnte nicht geladen werden.')}</p>
    {/await}
  {:else if showCommunity}
    <CommunitySongs songs={rows} {choose} {refresh} bind:results/>
  {:else if showContributions}
    <Contributions songs={rows} {choose}/>
  {:else if showStarters}
    <StarterSongs/>
  {:else}
  <p class="pageLead">{ui('Select a title for practice options or play directly. Songs are saved locally by default.',
    'Wähle einen Titel für die Übungsoptionen oder spiele direkt. Songs werden standardmäßig lokal gespeichert.')}</p>
  {#if rows.length}
  <div class="tools">
    <input type="search" aria-label={ui('Search songs','Songs suchen')} placeholder={ui('Title or artist…','Titel oder Interpret…')} bind:value={query}/>
    <button aria-pressed={favorites} onclick={()=>favorites=!favorites}>{favorites?'★':'☆'} {ui('Favorites','Favoriten')}</button>
    <select aria-label={ui('Sort','Sortierung')} bind:value={sort}>
      <option value="last">{tr('Recently played')}</option><option value="title">{tr('Title')}</option>
      <option value="added">{ui('Updated','Geändert')}</option><option value="best">{ui('High score','Bestpunktzahl')}</option>
    </select>
    <select aria-label={tr('Tuning')} bind:value={tuning}><option value="">{tr('Tuning')}</option>{#each tunings as t}<option value={t}>{t}</option>{/each}</select>
    <select aria-label="Capo" bind:value={capo}><option value="">Capo</option>{#each capos as n}<option value={String(n)}>Capo {n}</option>{/each}</select>
  </div>
  {/if}
  <div id="songList">
    <p role="status">{message}</p>
    {#if rows.length&&!filtered.length}<p>{ui('No matching songs.','Keine passenden Songs.')} <button onclick={()=>{query=tuning=capo='';favorites=false}}>{tr('Reset')}</button></p>{/if}
    {#each filtered as row (row.song.key)}
      {let song=$derived(row.song)}
      {let options=$derived(sources(song))}
      <div>
        <button class="art" style:--hue={parseInt(song.scoreId.slice(0,3),16)%360} aria-label={ui('Favorite','Favorit')+' · '+song.title} aria-pressed={row.favorite} onclick={()=>favorite(song,!row.favorite)}>
          {song.title.slice(0,1).toUpperCase()}<b>{row.favorite?'★':'☆'}</b>
        </button>
        <a class="details" href={player(song)} title={ui('Song overview','Songübersicht')}>
          <strong>{displaySong(song)}</strong>
          <span>{song.trackName}{options.length===1?' · '+source(song.backing):''}{song.backing?' · '+(row.synced?ui('Synced','Synchronisiert'):ui('No saved sync','Ohne gespeicherte Sync')):''}</span>
          {#if song.details}
            <span>{song.details.tuning} · Capo {song.details.capo} · {ui('Est. difficulty','Geschätzte Schwierigkeit')} {song.details.difficulty}/3</span>
          {/if}
          {#if song.publication}
            <span>{song.publication.label} · v{song.publication.revision} · {song.publication.credit} · {song.publication.license}</span>
          {/if}
          {#if row.last}
            <span>{ui('Progress','Fortschritt')} {row.progress}% · {ui('Accuracy','Trefferquote')} {row.accuracy}% · {tr('Record · ')}{row.best||'–'}</span>
            <progress max="100" value={row.progress} aria-label={tr('Progress')}></progress>
          {/if}
        </a>
        {#if options.length>1}
          <select class="source" aria-label={ui('Playback source','Wiedergabequelle')+' · '+displaySong(song)}
            disabled={!!switching} value={songKey(song.scoreId,song.backing)}
            onchange={event=>void switchSource(song,event.currentTarget.value)}>
            {#each options as option}
              <option value={songKey(song.scoreId,option)}>{source(option)}</option>
            {/each}
          </select>
        {/if}
        <a class="play appAction" href={player(song)+'&play=1'} aria-label={ui('Play','Spielen')+' · '+displaySong(song)}>▶ {ui('Play','Spielen')}</a>
        <div class="actions">
          <button class="more" title={more} aria-label={more+' · '+displaySong(song)} aria-expanded={menu?.key===song.key}
            onclick={e=>toggleMenu(song.key,e.currentTarget)}>⋯</button>
          {#if menu?.key===song.key}
            <div class={['options',{above:menu.above}]} role="group" aria-label={more}>
              <button onclick={()=>{closeMenu();form.open(song)}}>{tr('Edit')}</button>
              <button onclick={()=>{closeMenu();void video.open(song)}}>{ui('Add YouTube link','YouTube-Link hinzufügen')}</button>
              <button onclick={()=>location.hash='#arrange='+song.key}>{ui('Edit arrangement','Arrangement bearbeiten')}</button>
              {#if endpoint}<button onclick={()=>location.hash='#cloud='+song.key}>{ui('Back up or share','Sichern oder teilen')}</button>{/if}
              <button onclick={()=>location.hash='#export='+song.key}>{ui('Export project','Projekt exportieren')}</button>
              <button class="remove"  onclick={()=>{closeMenu();void remove(song)}}>{tr('Remove')}</button>
            </div>
          {/if}
        </div>
      </div>
    {/each}
  </div>
  <p class="dropHint">{tr('Drop your score and recording here, together or separately')}</p>
  <a href="practice.html">{tr('Load example')}</a>
  {/if}
  </div>
</main>
{/if}

<style>
  .tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
  .tools input{flex:1;min-width:145px;font-weight:450}
  .tools button[aria-pressed=true]{color:var(--accent);border-color:currentColor;background:var(--tint)}
  #songList button.art{position:relative;display:grid;place-items:center;min-height:0;width:78px;height:78px;border:0;border-radius:8px;color:var(--cream);font:500 32px var(--serif);background:repeating-radial-gradient(circle at 120% 104%,transparent 0 6px,#ffffff1f 7px 8px),linear-gradient(140deg,hsl(var(--hue) 22% 35%),var(--black))}
  .art b{position:absolute;right:4px;bottom:2px;color:var(--brass);font-size:18px}
  progress{width:min(300px,100%)}
  #songList{margin:var(--space) 0}
  #songList>div{display:flex;align-items:center;gap:8px;margin:12px 0;border:1px solid var(--line);border-radius:8px;background:var(--panel);padding:10px 16px}
  .details strong{font-size:17px;font-weight:650}
  .details span{display:block;color:var(--muted);font-size:13px;margin-top:4px}
  #songList .details{flex:1;min-width:0;padding:10px 0;overflow-wrap:anywhere;color:var(--text);text-decoration:none}
  #songList .details:hover{color:var(--accent)}
  .source{min-width:0;max-width:min(26%,240px);text-overflow:ellipsis}
  .play{white-space:nowrap}
  #songList>div:has(.details:hover){border-color:var(--accent)}
  .actions{position:relative}
  .more{border:0;background:transparent;color:var(--muted);font:700 22px/1 var(--sans);width:40px;padding:0}
  .more[aria-expanded=true],.more:hover,.options button:hover{background:var(--tint);color:var(--text)}
  .options{position:absolute;z-index:3;top:calc(100% + 4px);right:0;display:grid;min-width:205px;background:var(--panel);border:1px solid var(--line);padding:4px;border-radius:8px;box-shadow:0 6px 20px #21170d24}
  .options.above{top:auto;bottom:calc(100% + 4px)}
  .options button{text-align:left;border:0;min-height:42px}
  .options .remove{color:var(--bad)}
  .dropHint{margin:24px 0;line-height:1.7}
  @media(max-width:760px){
    .tools{display:grid;grid-template-columns:1.55fr 1.15fr 1fr}
    .tools input{grid-column:span 2}
    .tools :is(input,select,button){min-width:0;width:100%;padding-inline:7px;font-size:13px;text-overflow:ellipsis}
  }
  @media(max-width:680px){
    #songList>div{flex-wrap:wrap;padding:10px 12px;gap:10px}
    #songList button.art{flex:0 0 78px}
    #songList .details{flex-basis:calc(100% - 90px)}
    .source{max-width:100%;flex:1 1 165px}
    #songList .play{flex:1;padding-inline:8px}
    .more,.play{min-height:42px}
  }
  @media(max-width:370px){
    .tools{grid-template-columns:repeat(2,minmax(0,1fr))}
    .source{flex-basis:100%}
  }
</style>
