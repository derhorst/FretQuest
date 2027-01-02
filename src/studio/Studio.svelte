<script lang="ts">
  import PageHeader from '../shared/PageHeader.svelte';
  import {ui} from '../progress/profile.ts';
  import type {Song} from '../library/song-store.ts';
  import {endpoint} from '../sync/community-session.ts';
  import type {TabChoice} from './tab-import.ts';
  import ImportSongs from './ImportSongs.svelte';
  import ShareScore from '../library/ShareScore.svelte';
  import ProjectExport from './ProjectExport.svelte';
  import Arrange from './Arrange.svelte';
  let {rows,hash,dropped,refresh,choice,importSource}:{rows:Song[];choice?:TabChoice;importSource:(selection:TabChoice)=>void;hash:string;dropped:File[];refresh:()=>Promise<void>}=$props();
  const song=$derived(rows.find(s=>s.key===hash.split('=')[1]));
  const editing=$derived(hash.startsWith('#arrange='));
  const sharing=$derived(!!endpoint&&hash.startsWith('#share='));
  const importing=$derived(hash==='#add'||hash==='#import'||hash==='#paste');
  const title=$derived(sharing?ui('Share score','Partitur teilen'):importing?ui('Add songs','Songs hinzufügen'):
    hash==='#create'?ui('Create song','Song erstellen'):editing?ui('Edit arrangement','Arrangement bearbeiten'):ui('Export project','Projekt exportieren'));
</script>
<main class="pageFrame">
  <PageHeader {title} eyebrow={ui('My songs','Meine Songs')} back={choice?.origin??'#saved'}/>
  <div class="studio pageBody">
  {#if importing}
    <nav class="sectionTabs" aria-label={title}>
      <a href={hash} aria-current="page">{ui('Import','Importieren')}</a>
      {#if endpoint}<a href="#community">{ui('Search community','Community durchsuchen')}</a>{/if}
      <a href="#create">+ {ui('Create song','Song erstellen')}</a>
    </nav>
    <ImportSongs {choice} {importSource} {rows} {refresh} {dropped}/>
  {:else if hash==='#create'||(editing&&song)}
    <Arrange {song} {refresh}/>
  {:else if sharing&&song}
    <ShareScore {song}/>
  {:else if song}
    <ProjectExport {song}/>
  {:else}
    <p>{ui('Song unavailable','Song nicht verfügbar')}</p>
  {/if}
  </div>
</main>
<style>
  .studio :global(h3){font:600 23px/1.2 var(--serif);margin:0;overflow-wrap:anywhere}
  .studio :global(h2){color:var(--accent);letter-spacing:.1em;font-size:12px}
  .studio :global(.box){min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);display:grid;align-content:start;gap:14px;padding:var(--space)}
  .studio :global(.line){display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
  .studio :global(.pair){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px}
  .studio :global(.columns){display:grid;grid-template-columns:minmax(210px,28%) minmax(0,1fr);gap:16px;align-items:start}
  .studio :global(.stack){display:grid;gap:10px;min-width:0}
  .studio :global(.check){display:flex;gap:8px;align-items:center;font-size:15px;color:var(--text);cursor:pointer}
  .studio :global(:is(input:not([type=file],[type=checkbox]),select,textarea)){min-width:0;max-width:100%;padding:8px 10px;background:var(--bg);border:1px solid var(--line);border-radius:5px;color:var(--text);font:500 15px var(--sans)}
  .studio :global(label){min-width:0;font:600 13px var(--sans)}
  .studio :global(small){color:var(--muted);font-size:13px;overflow-wrap:anywhere}
  .studio :global(button[aria-pressed=true]){background:var(--tint);border-color:var(--accent);color:var(--accent)}
  .studio :global([role=alert]){color:var(--bad);overflow-wrap:anywhere}
  .studio :global(p){margin:0}
  .studio :global(.ok){color:var(--good);font-weight:600}
  @media(max-width:750px){.studio :global(.columns){grid-template-columns:minmax(0,1fr)}}
</style>
