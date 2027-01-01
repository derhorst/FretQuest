<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import type {Song} from '../library/song-store.ts';
  import ImportSongs from './ImportSongs.svelte';
  import ProjectExport from './ProjectExport.svelte';
  import Arrange from './Arrange.svelte';
  let {rows,hash,dropped,refresh}:{rows:Song[];hash:string;dropped:File[];refresh:()=>Promise<void>}=$props();
  const song=$derived(rows.find(s=>s.key===hash.split('=')[1]));
  const editing=$derived(hash.startsWith('#arrange='));
</script>
<main class="studio">
  <a class="back" href="#saved">← {ui('My songs','Meine Songs')}</a>
  {#if hash==='#add'||hash==='#paste'}
    <h1>{ui('Add songs','Songs hinzufügen')}</h1>
    <nav>
      <a href="#add" aria-current={hash==='#add'?'page':undefined}>{ui('Import files','Dateien importieren')}</a>
      <a href="#paste" aria-current={hash==='#paste'?'page':undefined}>{ui('Paste tabs or chords','Tabs oder Akkorde einfügen')}</a>
      <a href="#create">+ {ui('Create song','Song erstellen')}</a>
    </nav>
    <ImportSongs {rows} {refresh} {dropped} paste={hash==='#paste'}/>
  {:else if hash==='#create'||(editing&&song)}
    <Arrange {song} {refresh}/>
  {:else if song}
    <ProjectExport {song}/>
  {:else}
    <p>{ui('Song unavailable','Song nicht verfügbar')}</p>
  {/if}
</main>
<style>
  .studio{max-width:1180px;margin:auto;padding:20px clamp(14px,4vw,48px) 90px}
  .studio a{color:var(--accent);text-decoration:none;font-weight:650}
  .back{font-size:14px}
  .studio h1,.studio :global(h1){font:500 clamp(32px,5vw,46px)/1.12 var(--serif);letter-spacing:-.04em;margin:12px 0 18px;overflow-wrap:anywhere}
  nav{display:flex;flex-wrap:wrap;gap:6px 24px;margin-bottom:20px;border-bottom:1px solid var(--line)}
  nav a{padding:9px 0;color:var(--muted);border-bottom:3px solid transparent}
  nav a:hover,nav a[aria-current]{color:var(--accent);border-color:currentColor}
  .studio :global(h3){font:600 23px/1.2 var(--serif);margin:0;overflow-wrap:anywhere}
  .studio :global(h2){color:var(--accent);letter-spacing:.1em;font-size:12px}
  .studio :global(.box){min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;display:grid;align-content:start;gap:14px;padding:clamp(12px,2vw,20px)}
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
  @media(max-width:750px){.studio :global(.columns){grid-template-columns:minmax(0,1fr)}nav{font-size:14px}}
</style>
