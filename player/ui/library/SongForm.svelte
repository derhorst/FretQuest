<script lang="ts">
  import {scoreExtensions} from '../../src/notation/import-score.ts';
  import {flushSync} from 'svelte';
  import {tr} from '../../src/i18n/i18n.ts';
  import {songInfo} from '../../src/library/song-meta.ts';
  import {saveSong,type Song} from '../../src/library/song-store.ts';
  import type {ParsedSong} from '../../src/library/song-form.ts';

  let {done}:{done:(entry:Song,editing:boolean)=>Promise<void>}=$props();
  let dialog:HTMLDialogElement;
  let gp:HTMLInputElement,audio:HTMLInputElement,video:HTMLInputElement,paste:HTMLTextAreaElement;
  let existing=$state.raw<Song>();
  let parsed=$state.raw<ParsedSong>();
  let title=$state(''),artist=$state(''),message=$state(''),saving=$state(false);
  let version=0,timer:number|undefined;
  const dirty=new Set<string>();

  export function open(song?:Song){
    version++;
    clearTimeout(timer);
    existing=song;
    saving=false;
    parsed=undefined;
    dirty.clear();
    message='';
    gp.value=audio.value=video.value=paste.value='';
    const info=song && songInfo(song);
    title=info?.title??'';
    artist=info?.artist??'';
    flushSync();
    dialog.showModal();
  }

  function refresh(source:'score'|'audio'|'paste'){
    if(source==='score')paste.value='';
    if(source==='paste' && paste.value.trim())gp.value='';
    const request=++version;
    parsed=undefined;
    clearTimeout(timer);
    message=tr('Reading files…');
    timer=window.setTimeout(async()=>{
      try{
        const {inspectSong}=await import('../../src/library/song-form.ts');
        if(request!==version)return;
        const pasted=!!paste.value.trim();
        const file=pasted?new File([paste.value],tr('Tablature.txt'),{type:'text/plain'}):gp.files?.[0];
        const result=await inspectSong(file,audio.files?.[0],pasted);
        if(request!==version)return;
        parsed=result.parsed;
        if(!dirty.has('title'))title=result.info.title;
        if(!dirty.has('artist'))artist=result.info.artist;
        message=result.message;
      }catch(error){
        if(request===version)message=error instanceof Error?error.message:tr('Could not read score.');
      }
    },source==='paste'?250:0);
  }

  async function submit(event:SubmitEvent){
    event.preventDefault();
    if(saving||(!existing&&!parsed))return;
    if(!title.trim()){message=tr('Please enter a title.');return;}
    const request=version;
    saving=true;
    try{
      const {prepareSong}=await import('../../src/library/song-form.ts');
      if(request!==version)return;
      const {entry,file,sound}=await prepareSong({title:title.trim(),artist:artist.trim()},existing,parsed,
        audio.files?.[0],video.value.trim());
      if(request!==version || !dialog.open)return;
      await saveSong(entry,file,sound);
      if(request!==version || !dialog.open)return;
      dialog.close();
      await done(entry,!!existing);
    }catch(error){
      if(request===version)message=error instanceof Error?error.message:tr('Save failed. Please check browser memory.');
    }finally{saving=false;}
  }
</script>
<dialog bind:this={dialog} id="songEditor" class="menu">
  <h2 id="songHeading">{existing?tr('Edit song'):tr('Add song')}</h2>
  <form onsubmit={submit} id="songForm">
    <div id="songFiles" hidden={!!existing}>
      <div class="dropHint">Drop score and recording here</div>
      <small>ASCII Tabs · Chord Sheets · ChordPro · Guitar Pro · CDLC (open PSARC + XML) · MusicXML / MXL · MIDI · TablEdit · Capella XML · alphaTex</small>
      <label>Score file<input type="file" id="newGP" accept={scoreExtensions} bind:this={gp} onchange={()=>refresh('score')}></label>
      <label>Paste tabs or chords<textarea id="songText" bind:this={paste} oninput={()=>refresh('paste')} rows="6" wrap="off" spellcheck="false" maxlength="500000" placeholder="ASCII tab, chord sheet or ChordPro"></textarea></label>
      <span class="sub">Paste six tab lines or a chord sheet. Use bar lines to group chords. Aligned lyrics preserve bar spacing. Otherwise each chord gets one bar. Sync starts automatically with a recording.</span>
      <label>Recording (optional)<input type="file" id="newAudio" bind:this={audio} onchange={()=>refresh('audio')} accept="audio/*,.ogg,.flac"></label>
      <label>Or YouTube link<input type="text" id="newVideo" bind:this={video} ></label>
    </div>
    <label>Title<input bind:value={title} oninput={()=>dirty.add('title')} id="newTitle" required></label>
    <label>Artist<input bind:value={artist} oninput={()=>dirty.add('artist')} id="newArtist"></label>
    <span id="songError" role="status">{message}</span>
    <button id="saveEntry" disabled={saving||(!existing&&!parsed)}>{existing?tr('Save'):tr('Save & open')}</button>
    <button id="cancelEntry" onclick={()=>dialog.close()} type="button">Back</button>
  </form>
</dialog>
