<script lang="ts">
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
  import Contributions from './Contributions.svelte';
  import {endpoint} from '../sync/community-session.ts';

  import {mountDrop} from './file-drop.ts';
  let dropped=$state.raw<File[]>([]);
  let hash=$state(location.hash);
  const studio=$derived(/^#(add$|paste$|create$|arrange=|export=)/.test(hash));
  let form=$state<SongForm>()!;
  let video=$state<AddYouTube>()!;
  let rows=$state.raw<Song[]>([]);
  let message=$state(tr('Loading library…'));
  let revision=0;
  let ready=$state(false);
  const showStarters=$derived(hash==='#starters'||(!hash&&ready&&!rows.length));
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
      if(studio&&hash!=='#add'&&!confirm(ui('Switch to file import?','Zum Dateiimport wechseln?')))return;
      dropped=files;
      location.hash='#add';
    });
  });
  const player=(song:Song)=>'practice.html?song='+encodeURIComponent(song.key);

  let menu=$state<{key:string;trigger:HTMLButtonElement;above:boolean}>();
  const more=ui('More actions','Weitere Aktionen');
  function toggleMenu(key:string,trigger:HTMLButtonElement){
    const rect=trigger.getBoundingClientRect();
    menu=menu?.key===key?undefined:{key,trigger,above:innerHeight-rect.bottom<250&&rect.top>250};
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
</script>

<svelte:window onhashchange={()=>{menu=undefined;hash=location.hash;if(hash!=='#add')dropped=[];if(!studio)void refresh();window.scrollTo(0,0)}} onpageshow={event=>{if(event.persisted)void refresh();}}
  onpointerdown={dismissOutside} onfocusin={dismissOutside} onkeydown={e=>{if(menu&&e.key==='Escape')closeMenu()}}/>
{#if endpoint&&hash==='#admin'}
  {#await import('./Administration.svelte')}
    <main>{tr('Loading…')}</main>
  {:then module}
    <main><module.default/></main>
  {:catch}
    <main role="alert">{ui('Could not load administration.','Verwaltung konnte nicht geladen werden.')}</main>
  {/await}
{:else if studio}
  {#if ready}
    {#await import('../studio/Studio.svelte')}
      <main>{tr('Loading…')}</main>
    {:then module}
      {#key hash}<module.default {rows} {hash} {dropped} {refresh}/>{/key}
    {:catch error}
      <main role="alert">{String(error)}</main>
    {/await}
  {/if}
{:else}
<SongForm bind:this={form} done={refresh}/>
<AddYouTube bind:this={video} {refresh}/>
<main id="library">

  <div class="heading">
    <h1>{tr('My songs')}</h1>
    <button class="primary" id="addSong" onclick={()=>location.hash='#add'}>+ {tr('Add song')}</button>
  </div>
  <nav class="shelves" aria-label={ui('Collections','Sammlungen')}>
    <a href="#saved" aria-current={!showStarters&&!showContributions?'page':undefined}>{ui('Saved songs','Gespeichert')} <span>{rows.length}</span></a>
    <a href="#starters" aria-current={showStarters?'page':undefined}>{ui('Starter Songs','Starter-Songs')} <span>{starters.length}</span></a>
    {#if endpoint}<a href="#contributions" aria-current={showContributions?'page':undefined}>{ui('My contributions','Meine Beiträge')}</a>{/if}
  </nav>
  {#if showContributions}
    <Contributions songs={rows}/>
  {:else if showStarters}
    <StarterSongs/>
  {:else}
  <p class="sub">{tr('Select a song to open it. Songs and high scores stay in this browser. YouTube videos load when opened.')}</p>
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
        <a class="play" href={player(song)+'&play=1'} aria-label={ui('Play','Spielen')+' · '+displaySong(song)}>▶ {ui('Play','Spielen')}</a>
        <div class="actions">
          <button class="more" title={more} aria-label={more+' · '+displaySong(song)} aria-expanded={menu?.key===song.key}
            onclick={e=>toggleMenu(song.key,e.currentTarget)}>⋯</button>
          {#if menu?.key===song.key}
            <div class={['options',{above:menu.above}]} role="group" aria-label={more}>
              <button onclick={()=>{closeMenu();form.open(song)}}>{tr('Edit')}</button>
              <button onclick={()=>{closeMenu();void video.open(song)}}>{ui('Add YouTube link','YouTube-Link hinzufügen')}</button>
              <button onclick={()=>location.hash='#arrange='+song.key}>{ui('Edit arrangement','Arrangement bearbeiten')}</button>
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

</main>
{/if}

<style>
  main{max-width:980px;margin:0 auto;padding:24px 4vw}
  .shelves{display:flex;align-items:end;gap:clamp(8px,3vw,36px);border-bottom:1px solid var(--line);margin:10px 0 18px;font-size:clamp(13px,3.4vw,16px)}
  .shelves a{padding:10px 0;color:var(--muted);text-decoration:none;font-weight:650;border-bottom:3px solid transparent}
  .shelves a[aria-current],.shelves a:hover{color:var(--accent);border-color:currentColor}
  .shelves span{display:inline-block;font-size:12px;background:var(--panel);padding:1px 6px;border-radius:5px}
  .tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
  .tools input{flex:1;min-width:145px;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:5px;padding:10px;font:inherit}
  .tools button[aria-pressed=true],b{color:var(--gold)}
  #songList button.art{position:relative;display:grid;place-items:center;min-height:0;width:78px;height:78px;border:0;border-radius:8px;color:var(--cream);font:500 32px var(--serif);background:repeating-radial-gradient(circle at 120% 104%,transparent 0 6px,#ffffff1f 7px 8px),linear-gradient(140deg,hsl(var(--hue) 22% 35%),var(--black))}
  .art b{position:absolute;right:4px;bottom:2px;font-size:18px}
  progress{width:min(300px,100%)}
  .heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:8px 0 12px}
  h1{margin:0;font:500 clamp(32px,5vw,46px)/1.1 var(--serif);letter-spacing:-.04em}
  #songList{margin:26px 0}
  #songList>div{display:flex;align-items:center;gap:8px;margin:10px 0;border:1px solid var(--line);border-radius:8px;background:var(--panel);padding:10px 16px}
  .details span{display:block;color:var(--muted);font-size:13px;margin-top:4px}
  #songList .details{flex:1;min-width:0;padding:10px 0;overflow-wrap:anywhere;color:var(--text);text-decoration:none}
  #songList .details:hover{color:var(--accent)}
  .source{min-width:0;max-width:min(26%,240px);text-overflow:ellipsis}
  .play{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:7px 14px;border-radius:5px;font-size:14px;font-weight:700;white-space:nowrap;background:var(--brass);color:var(--black);text-decoration:none}
  .play:hover{background:#f0d7a8}
  .actions{position:relative}
  .more{border:0;background:transparent;color:var(--muted);font:700 22px/1 var(--sans);width:40px;padding:0}
  .more[aria-expanded=true],.more:hover,.options button:hover{background:var(--tint);color:var(--text)}
  .options{position:absolute;z-index:3;top:calc(100% + 4px);right:0;display:grid;min-width:205px;background:var(--panel);border:1px solid var(--line);padding:4px;border-radius:8px;box-shadow:0 6px 20px #21170d24}
  .options.above{top:auto;bottom:calc(100% + 4px)}
  .options button{text-align:left;border:0;min-height:42px}
  .options .remove{color:var(--bad)}
  .dropHint{margin:24px 0;line-height:1.7}
  @media(max-width:680px){
    #songList>div{flex-wrap:wrap}
    #songList button.art{flex:0 0 78px}
    #songList .details{flex-basis:calc(100% - 90px)} .tools select{max-width:100%}
    .source{max-width:100%;flex:1 1 165px}
    #songList .play{flex:1;padding-inline:8px}
    .more,.play{min-height:42px}
  }
  @media(max-width:500px){
    .shelves{justify-content:space-between;font-size:13px;gap:8px}
    .shelves a{flex:1;align-self:stretch;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.3}
    .shelves span{display:none}
  }
</style>
