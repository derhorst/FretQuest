<script lang="ts">
  import {tr} from '../src/i18n.ts';
  import {pauseMenu,songs,startup} from '../src/practice-state.ts';
  import {displaySong} from '../src/song-meta.ts';
  import {listSongs,readSong,removeSong,type Song} from '../src/song-store.ts';
  import SongForm from './SongForm.svelte';
  let dialog:HTMLDialogElement;
  let form:SongForm;
  let rows=$state.raw<Song[]>([]);
  let message=$state(''),busy=$state('');
  let revision=0;

  export function open(){
    $pauseMenu();
    dialog.showModal();
    if($songs)void refresh();
  }

  $effect(()=>{
    const library=$songs;
    return library?.revision.subscribe(()=>{if(dialog.open)void refresh();});
  });

  async function refresh(){
    const id=++revision;
    try{
      const data=await listSongs();
      if(id!==revision)return;
      rows=data;
      message=data.length?'':tr('No saved songs yet. Add your first score.');
    }catch{if(id===revision)message=tr('Library unavailable. Check storage and connection.');}
  }

  async function load(song:Song,file?:File,audio?:File,editing=false){
    if(editing){$songs.edited(song);return;}
    busy=song.key;
    try{
      if(!file)[file,audio]=await readSong(song);
      await $songs.load(file,song,audio);
      dialog.close();
    }catch{message=tr('Could not open song. Select the original files again.');}
    finally{busy='';}
  }

  async function remove(song:Song){
    if(!confirm('„'+song.title+tr('” from “My songs”? Original files and markers will be kept.')))return;
    try{
      await removeSong(song);
      $songs.removed(song);
      await refresh();
    }catch{message=tr('Removal failed.');}
  }

  function source(song:Song){
    const backing=song.backing;
    return !backing?tr('No recording'):backing.kind==='youtube'?'YouTube · '+backing.id:backing.name;
  }
</script>

<SongForm bind:this={form} done={load}/>
<dialog bind:this={dialog} id="library" class="menu" aria-labelledby="libraryTitle">
  <form method="dialog"><button>Close</button></form>
  <h2 id="libraryTitle">My songs</h2>
  <p class="sub">Select a song to open it. Songs and high scores stay in this browser. YouTube videos load when opened.</p>
  <div id="songList">
    {#if !$songs}{$startup || tr('Loading library…')}{:else}
      {message}
      {#each rows as song (song.key)}
        <div>
          <button disabled={!!busy} onclick={()=>load(song)}>
            <strong>{displaySong(song)}</strong>
            <span>{[song.name,song.trackName,source(song)].join(' · ')}</span>
          </button>
          <button disabled={!!busy} onclick={()=>form.open(song)}>{tr('Edit')}</button>
          <button disabled={!!busy} onclick={()=>remove(song)}>{tr('Remove')}</button>
        </div>
      {/each}
    {/if}
  </div>
  <button id="addSong" disabled={!$songs||!!busy} onclick={()=>form.open()}>+ Add song</button>
  <p class="dropHint">Drop your score and recording here, together or separately<br>ASCII Tabs · Chord Sheets · ChordPro · Guitar Pro · Rocksmith CDLC (open PSARC with XML) · MusicXML / MXL · MIDI · TablEdit · Capella XML · alphaTex</p>
  <span id="dropError" role="alert"></span>
  <a class="home" href="./">← Main menu</a>
</dialog>
