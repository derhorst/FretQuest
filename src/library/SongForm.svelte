<script lang="ts">
  import {tr} from '../i18n/i18n.ts';
  import {songInfo} from './song-meta.ts';
  import {readSong,saveSong,type Song} from './song-store.ts';
  let {done}:{done:()=>Promise<void>}=$props();
  let dialog:HTMLDialogElement;
  let existing=$state.raw<Song>();
  let title=$state(''),artist=$state(''),message=$state(''),saving=$state(false);
  export function open(song:Song){
    existing=song;
    ({title,artist}=songInfo(song));
    message='';
    dialog.showModal();
  }
  async function submit(event:SubmitEvent){
    event.preventDefault();
    if(!existing||saving||!title.trim())return;
    saving=true;
    try{
      const [file,sound]=await readSong(existing);
      await saveSong({...existing,title:title.trim(),artist:artist.trim(),updated:Date.now()},file,sound);
      dialog.close();
      await done();
    }catch{message=tr('Save failed. Please check browser memory.');}
    finally{saving=false;}
  }
</script>
<dialog bind:this={dialog} id="songEditor" class="menu">
  <h2>{tr('Edit song')}</h2>
  <form onsubmit={submit} id="songForm">
    <label>{tr('Title')}<input bind:value={title} maxlength="200" required></label>
    <label>{tr('Artist')}<input bind:value={artist} maxlength="200"></label>
    <span role="status">{message}</span>
    <button disabled={saving||!title.trim()}>{tr('Save')}</button>
    <button id="cancelEntry" onclick={()=>dialog.close()} type="button">{tr('Back')}</button>
  </form>
</dialog>
