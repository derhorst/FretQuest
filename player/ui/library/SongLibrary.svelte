<script lang="ts">
  import {tr} from '../../src/i18n/i18n.ts';
  import {ui,forgetActivity} from '../../src/progress/profile.ts';
  import {songStats,updateSong,synced} from '../../src/library/song-stats.ts';
  import {initRecords} from '../../src/progress/shared.ts';
  import {onMount} from 'svelte';
  import {displaySong} from '../../src/library/song-meta.ts';
  import {listSongs,removeSong,type Song} from '../../src/library/song-store.ts';
  import StarterSongs from './StarterSongs.svelte';
  import {starters} from '../../src/library/starter-songs.ts';
  import SongForm from './SongForm.svelte';

  let form:SongForm;
  let rows=$state.raw<Song[]>([]);
  let message=$state(tr('Loading library…'));
  let revision=0;
  let hash=$state(location.hash);
  let ready=$state(false);
  const showStarters=$derived(hash==='#starters'||(!hash&&ready&&!rows.length));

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
  onMount(()=>{void initRecords().then(refresh);});
  const player=(song:Song)=>'practice.html?song='+encodeURIComponent(song.key);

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

  async function saved(song:Song,editing:boolean){
    if(editing)await refresh();
    else location.assign(player(song));
  }

  async function remove(song:Song){
    if(!confirm('„'+song.title+tr('” from “My songs”? Original files and markers will be kept.')))return;
    try{
      await removeSong(song);
      forgetActivity(player(song));
      await refresh();
    }catch{message=tr('Removal failed.');}
  }

  function source(song:Song){
    const backing=song.backing;
    return !backing?tr('No recording'):backing.kind==='youtube'?'YouTube · '+backing.id:backing.name;
  }
</script>

<svelte:window onhashchange={()=>hash=location.hash} onpageshow={event=>{if(event.persisted)void refresh();}}/>
<SongForm bind:this={form} done={saved}/>
<main id="library">

  <div class="heading">
    <h1>My songs</h1>
    <button class="primary" id="addSong" onclick={()=>form.open()}>+ Add song</button>
  </div>
  <nav class="shelves" aria-label={ui('Collections','Sammlungen')}>
    <a href="#saved" aria-current={!showStarters?'page':undefined}>{ui('Saved songs','Gespeichert')} <span>{rows.length}</span></a>
    <a href="#starters" aria-current={showStarters?'page':undefined}>{ui('Starter Songs','Starter-Songs')} <span>{starters.length}</span></a>
  </nav>
  {#if showStarters}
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
      <div>
        <button class="art" style:--hue={parseInt(song.scoreId.slice(0,3),16)%360} aria-label={ui('Favorite','Favorit')+' · '+song.title} aria-pressed={row.favorite} onclick={()=>favorite(song,!row.favorite)}>
          {song.title.slice(0,1).toUpperCase()}<b>{row.favorite?'★':'☆'}</b>
        </button>
        <a href={player(song)}>
          <strong>{displaySong(song)}</strong>
          <span>{song.trackName} · {source(song)} {song.backing?' · '+(row.synced?ui('Synced','Synchronisiert'):ui('No saved sync','Ohne gespeicherte Sync')):''}</span>
          {#if song.details}
            <span>{song.details.tuning} · Capo {song.details.capo} · {ui('Est. difficulty','Geschätzte Schwierigkeit')} {song.details.difficulty}/3</span>
          {/if}
          {#if row.last}
            <span>{ui('Progress','Fortschritt')} {row.progress}% · {ui('Accuracy','Trefferquote')} {row.accuracy}% · {tr('Record · ')}{row.best||'–'}</span>
            <progress max="100" value={row.progress} aria-label={tr('Progress')}></progress>
          {/if}
        </a>
        <button onclick={()=>form.open(song)}>{tr('Edit')}</button>
        <button onclick={()=>remove(song)}>{tr('Remove')}</button>
      </div>
    {/each}
  </div>
  <p class="dropHint">{tr('Drop your score and recording here, together or separately')}</p>
  <a href="practice.html">{tr('Load example')}</a>
  {/if}
  <span id="dropError" role="alert"></span>
</main>

<style>
  main{max-width:980px;margin:0 auto;padding:24px 4vw}
  .shelves{display:flex;gap:clamp(10px,4vw,36px);border-bottom:1px solid var(--line);margin:10px 0 18px;font-size:clamp(13px,3.8vw,16px)}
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
  #songList>div{border:1px solid var(--line);border-radius:8px;background:var(--panel);padding:10px 16px}
  #songList a{flex:1;min-width:0;padding:10px 0;overflow-wrap:anywhere;color:var(--text);text-decoration:none}
  #songList a:hover{color:var(--accent)}
  .dropHint{margin:24px 0;line-height:1.7}
  @media(max-width:600px){
    #songList>div{flex-wrap:wrap}
    #songList a{flex-basis:calc(100% - 90px)} .tools select{max-width:100%}
  }
</style>
