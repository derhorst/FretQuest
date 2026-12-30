import {tr} from './i18n.ts';
import {importSong} from './import-score.ts';
import { $ } from './dom.ts';
import { fileId } from './file-id.ts';
import { listTracks } from './score.ts';
import { videoId } from './youtube.ts';
import { saveSong, readSong, songKey, type Song } from './song-store.ts';
import { songInfo, suggest, type Info } from './song-meta.ts';

export function mountSongForm(done:(song:Song, file:File, audio:File|undefined, editing:boolean)=>Promise<void>) {
  const dialog = $<HTMLDialogElement>('songEditor');
  const form = $<HTMLFormElement>('songForm');
  const input = (id:string)=>$<HTMLInputElement>(id);
  const gp=input('newGP'), audio=input('newAudio'), video=input('newVideo');
  const fields={title:input('newTitle'),artist:input('newArtist')};
  const save=$<HTMLButtonElement>('saveEntry'), error=$('songError');
  let existing:Song|undefined;
  let parsed: {file:File; scoreId:string; track:number; trackName:string}|undefined;
  let version=0;
  const dirty=new Set<string>();
  for (const [key,field] of Object.entries(fields)) field.oninput=()=>dirty.add(key);

  const paste=$<HTMLTextAreaElement>('songText');
  let timer:number|undefined;
  gp.onchange=()=>{paste.value='';void refresh();};
  audio.onchange=()=>void refresh();
  paste.oninput=()=>{
    if(paste.value.trim()) gp.value='';
    version++;
    parsed=undefined;
    save.disabled=true;
    clearTimeout(timer);
    timer=window.setTimeout(refresh,250);
  };
  async function refresh(){
    clearTimeout(timer);
    const request=++version;
    const recording=audio.files?.[0];
    const file=paste.value.trim()?new File([paste.value],tr('Tabulatur.txt'),{type:'text/plain'}):gp.files?.[0];
    parsed=undefined;
    save.disabled=true;
    error.textContent=tr('Dateien werden gelesen …');
    try {
      let tags:Partial<Info>={};
      if(recording) {
        try {
          const {parseBlob}=await import('music-metadata');
          tags=(await parseBlob(recording,{skipCovers:true})).common;
        } catch { /* Untagged or unsupported recording, use the filename. */ }
      }
      const bytes=await file?.arrayBuffer();
      const score=bytes && await importSong(new Uint8Array(bytes),undefined,file?.name);
      const track=score && listTracks(score).find(t=>t.playable);
      const scoreId=bytes && await fileId(bytes);
      if(request!==version) return;
      if(file && scoreId && track) parsed={file,scoreId,track:track.index,trackName:track.name};
      const info=suggest(score??{},tags,paste.value.trim()?'':file?.name??'',recording?.name??'');
      for(const key of ['title','artist'] as const) if(!dirty.has(key)) fields[key].value=info[key] || (key==='title' && track?tr('Tabulatur'):'');
      error.textContent=file && !track?tr('Keine spielbare Gitarrenspur gefunden.'):score && paste.value.trim()?score.masterBars.length+tr(' Takte erkannt · Rhythmus geschätzt'):'';
      save.disabled=!parsed;
    } catch (e) { if(request===version) error.textContent=e instanceof Error ? e.message : tr('Notendatei konnte nicht gelesen werden.'); }
  };
  $('cancelEntry').onclick=()=>dialog.close();
  form.onsubmit=async event=>{
    event.preventDefault();
    const info={title:fields.title.value.trim(),artist:fields.artist.value.trim(),updated:Date.now()};
    if(!info.title) {error.textContent=tr('Bitte einen Titel eingeben.');return;}
    const link=video.value.trim(), id=videoId(link), recording=audio.files?.[0];
    if(link && (!id || recording)) {error.textContent=tr('Bitte eine Aufnahme oder einen gültigen YouTube-Link auswählen.');return;}
    save.disabled=true;
    const edit=existing;
    const request=version;
    try {
      let entry:Song, file:File, sound:File|undefined;
      if(edit) {
        entry={...edit,...info};
        [file,sound]=await readSong(edit);
      } else {
        if(!parsed) return;
        const {file:source,...data}=parsed;
        file=source;
        sound=recording;
        const backing=recording?{kind:'local' as const,id:await fileId(await recording.arrayBuffer()),name:recording.name}
          :id?{kind:'youtube' as const,id}:undefined;
        entry={...data,...info,name:file.name,key:songKey(data.scoreId,backing),backing};
      }
      if(request!==version || !dialog.open) return;
      await saveSong(entry,file,sound);
      if(request!==version || !dialog.open) return;
      dialog.close();
      await done(entry,file,sound,!!edit);
    } catch { error.textContent=tr('Speichern fehlgeschlagen. Bitte Browserspeicher prüfen.'); }
    finally { if(request===version) save.disabled=false; }
  };
  return (song?:Song)=>{
    version++;
    clearTimeout(timer);
    form.reset();
    parsed=undefined;
    existing=song;
    dirty.clear();
    error.textContent='';
    $('songFiles').hidden=!!song;
    $('songHeading').textContent=song?tr('Song bearbeiten'):tr('Song hinzufügen');
    save.textContent=song?tr('Speichern'):tr('Speichern & öffnen');
    save.disabled=!song;
    if(song) {
      const info=songInfo(song);
      fields.title.value=info.title;
      fields.artist.value=info.artist;
    }
    dialog.showModal();
  };
}
