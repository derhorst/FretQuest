<script lang="ts">
  import {tick} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {videoId} from '../sync/video-id.ts';
  import {displaySong} from './song-meta.ts';
  import {addVideo,type Song} from './song-store.ts';

  let {refresh}:{refresh:()=>Promise<void>}=$props();
  let dialog:HTMLDialogElement;
  let input=$state<HTMLInputElement>()!;
  let source=$state.raw<Song>(),link=$state(''),saving=$state(false),error=$state('');
  let result=$state.raw<Awaited<ReturnType<typeof addVideo>>>();
  const id=$derived(videoId(link));

  export async function open(song:Song){
    source=song;
    link=error='';
    result=undefined;
    await tick();
    dialog.showModal();
    input.focus();
  }
  async function submit(event:SubmitEvent){
    event.preventDefault();
    if(!source||!id||saving)return;
    saving=true;
    error='';
    try{
      result=await addVideo(source,id);
      await refresh();
    }catch{error=tr('Save failed. Check storage and connection.');}
    finally{saving=false;}
  }
</script>

<dialog bind:this={dialog} class="menu" aria-labelledby="videoTitle" oncancel={e=>{if(saving)e.preventDefault()}}>
  <h2 id="videoTitle">{ui('Add YouTube link','YouTube-Link hinzufügen')}</h2>
  {#if source}
    <strong>{displaySong(source)}</strong>
    {#if result}
      <p role="status">{result.added
        ?ui('Video added to this song. You can switch recordings in My songs.','Video zum Song hinzugefügt. Unter „Meine Songs“ kannst du die Aufnahme wechseln.')
        :ui('This video was already linked. It is now selected.','Dieses Video war bereits verknüpft und ist jetzt ausgewählt.')}</p>
      <div class="buttons">
        <a href={'practice.html?song='+encodeURIComponent(result.key)}>{ui('Open song','Song öffnen')} →</a>
        <button onclick={()=>dialog.close()}>{ui('Done','Fertig')}</button>
      </div>
    {:else}
      <p>{ui('Use this video for playback. Your other recordings and their sync markers stay available. YouTube loads when you open the song.',
        'Das Video wird für die Wiedergabe ausgewählt. Deine anderen Aufnahmen und ihre Marker bleiben erhalten. YouTube lädt erst beim Öffnen des Songs.')}</p>
      <form onsubmit={submit}>
        <label>{ui('YouTube link','YouTube-Link')}
          <input type="url" required bind:this={input} bind:value={link} placeholder="https://youtu.be/…"
            disabled={saving} aria-invalid={!!link.trim()&&!id}/>
        </label>
        {#if link.trim()&&!id}<small role="alert">{tr('Please include a valid YouTube video link.')}</small>{/if}
        {#if error}<small role="alert">{error}</small>{/if}
        <div class="buttons">
          <button type="button" class="cancel" disabled={saving} onclick={()=>dialog.close()}>{ui('Cancel','Abbrechen')}</button>
          <button disabled={saving||!id}>{tr('Save')}</button>
        </div>
      </form>
    {/if}
  {/if}
</dialog>

<style>
  dialog{overflow-wrap:anywhere}
  p{color:var(--muted);line-height:1.45;font-size:15px}
  .menu form,label{float:none;display:grid;gap:10px}
  label{font-size:14px;font-weight:600;min-width:0}
  input{padding:10px;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:5px;width:100%;min-width:0;box-sizing:border-box;font:400 16px var(--sans)}
  [role=alert]{color:var(--bad)}
  .buttons{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:8px}
  .menu form button.cancel{background:transparent;color:inherit;font-weight:500}
  a{color:var(--accent);font-weight:650;margin-right:auto}
</style>
