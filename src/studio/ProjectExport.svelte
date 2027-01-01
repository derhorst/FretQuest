<script lang="ts">
  import {readSong,type Song} from '../library/song-store.ts';
  import {settingsFor} from './transfer.ts';
  import {pack} from './project.ts';
  import {ui} from '../progress/profile.ts';
  let {song}:{song:Song}=$props();
  let score=$state(false),audio=$state(false),busy=$state(false),message=$state('');
  const settings=$derived(settingsFor(song));
  async function download(){
    busy=true;message='';
    try{
      const [file,sound]=await readSong(song);
      const blob=pack(song,file,sound,settings,{score,audio});
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=song.title.replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,100)+'.fretted';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      message=ui('Download started','Download gestartet');
    }catch(e){message=String(e);}
    finally{busy=false;}
  }
</script>
<h1>{ui('Export project','Projekt exportieren')}</h1>
<section class="box">
  <h3>{song.title}</h3>
  <p>{song.artist||song.trackName} · {settings.timing?.anchors.length??0} {ui('sync markers','Sync-Marker')}</p>
  <p>{ui('Includes file IDs, track, saved sections, timing and repeat choices. Practice history stays private.',
    'Enthält Datei-IDs, Spur, gespeicherte Abschnitte, Zeitmarken und Wiederholungen. Dein Fortschritt bleibt privat.')}</p>
  {#if song.backing?.kind==='youtube'}<p>YouTube · {song.backing.id}</p>{/if}
  <label class="check"><input type="checkbox" bind:checked={score}/> {ui('Include score or editable arrangement','Noten oder bearbeitbares Arrangement einbetten')}</label>
  {#if song.backing?.kind==='local'}
    <label class="check"><input type="checkbox" bind:checked={audio}/> {ui('Include recording','Aufnahme einbetten')}</label>
  {/if}
  <small>{ui('Recipients need identical copies of any omitted files. Only share material you have permission to distribute.',
    'Für ausgelassene Dateien werden identische Kopien benötigt. Teile nur Material, das du weitergeben darfst.')}</small>
  <div class="line">
    <button class="primary" onclick={download} disabled={busy}>{ui('Download .fretted',' .fretted herunterladen')}</button>
    <span role="status">{message}</span>
  </div>
</section>
