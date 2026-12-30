import {tr} from './i18n.ts';
import { mountSongForm } from './song-form.ts';
import { displaySong } from './song-meta.ts';
import { $ } from './dom.ts';
import { listSongs, readSong, removeSong, saveSong, songKey, type Song, type Backing } from './song-store.ts';

export class SongLibrary {
  private dialog = $<HTMLDialogElement>('library');
  private status = $('libraryStatus');
  private current?: Song;

  private edit: ReturnType<typeof mountSongForm>;
  private load: (file: File, song: Song, audio?: File) => Promise<void>;

  constructor(load: (file: File, song: Song, audio?: File) => Promise<void>, pause: () => void) {
    this.load = load;
    this.edit = mountSongForm(async (song,file,audio,editing)=>{
      if(editing) {
        if(this.current?.key===song.key) this.select(song);
        await this.refresh();
      } else {
        this.dialog.close();
        await load(file,song,audio);
      }
    });
    $('addSong').onclick=()=>this.edit();
    $<HTMLButtonElement>('addSong').disabled=false;
    if(this.dialog.open) void this.refresh();
    $('openLibrary').onclick = () => {
      pause();
      this.dialog.showModal();
      void this.refresh();
    };
  }

  get active() { return !!this.current; }

  select(song:Song) {
    this.current=song;
    $('title').textContent=displaySong(song);
  }

  clear() {
    this.current = undefined;
    this.status.textContent = '';
  }

  async remember(score: File, scoreId: string, track: number, backing?: Backing, audio?: File) {
    const song: Song = {
      key: songKey(scoreId,backing), scoreId, name:score.name, backing, track,
      title:this.current?.title || $('title').textContent || score.name, artist:this.current?.artist,
      trackName:$<HTMLSelectElement>('track').selectedOptions[0]?.text ?? '',
      updated: Date.now()
    };
    this.current = song;
    this.status.textContent = tr('Wird lokal gespeichert …');
    try {
      await saveSong(song,score,audio,true);
      if (this.current===song && song.artist!==undefined) this.select(song);
      if (this.current===song) this.status.textContent = tr('✓ Lokal gespeichert');
      if (this.dialog.open) await this.refresh();
    } catch {
      if (this.current===song) this.status.textContent = tr('Speichern fehlgeschlagen. Bitte Speicher und Verbindung prüfen.');
    }
  }

  private async refresh() {
    const list = $('songList');
    try {
      const songs = await listSongs();
      list.replaceChildren();
      if (!songs.length) list.textContent = tr('Noch keine Songs gespeichert. Füge deine erste Notendatei hinzu.');
      for (const song of songs) {
        const row = document.createElement('div');
        const open = document.createElement('button');
        const title = document.createElement('strong');
        title.textContent = displaySong(song);
        const info = document.createElement('span');
        const source = song.backing;
        const label = !source ? tr('Ohne Aufnahme') : source.kind==='youtube' ? 'YouTube · '+source.id : source.name;
        info.textContent = [song.name, song.trackName, label].join(' · ');
        open.append(title,info);
        open.onclick = async () => {
          open.disabled = true;
          try {
            const [file,audio] = await readSong(song);
            this.dialog.close();
            await this.load(file,song,audio);
          } catch {
            $('message').textContent = tr('Song konnte nicht geöffnet werden. Bitte Originaldateien erneut auswählen.');
            this.dialog.close();
          } finally { open.disabled = false; }
        };
        const remove = document.createElement('button');
        remove.textContent = tr('Entfernen');
        remove.onclick = async () => {
          if (!confirm('„'+song.title+tr('“ aus „Meine Songs“ entfernen? Originaldateien und Taktmarken bleiben erhalten.'))) return;
          try {
            await removeSong(song);
            if (this.current?.key===song.key) this.clear();
            await this.refresh();
          } catch { list.textContent = tr('Entfernen fehlgeschlagen.'); }
        };
        const edit=document.createElement('button');
        edit.textContent=tr('Bearbeiten');
        edit.onclick=()=>this.edit(song);
        row.append(open,edit,remove);
        list.append(row);
      }
    } catch { list.textContent = tr('Bibliothek nicht verfügbar. Bitte Speicher und Verbindung prüfen.'); }
  }
}
