import {tr} from './i18n.ts';
import {get} from 'svelte/store';
import {scoreName,trackChoices,libraryStatus} from './practice-state.ts';
import {writable} from 'svelte/store';
import { displaySong } from './song-meta.ts';
import { saveSong, songKey, type Song, type Backing } from './song-store.ts';

export class SongLibrary {
  private current?:Song;
  readonly revision=writable(0);
  readonly load:(file:File,song:Song,audio?:File)=>Promise<void>;

  constructor(load:SongLibrary['load']){this.load=load;}

  removed(song:Song){
    if(this.current?.key===song.key)this.clear();
  }

  edited(song:Song){
    if(this.current?.key===song.key)this.select(song);
    this.revision.update(n=>n+1);
  }

  get active() { return !!this.current; }

  select(song:Song) {
    this.current=song;
    scoreName.set(displaySong(song));
  }

  clear() {
    this.current = undefined;
    libraryStatus.set('');
  }

  async remember(score: File, scoreId: string, track: number, backing?: Backing, audio?: File) {
    const song: Song = {
      key: songKey(scoreId,backing), scoreId, name:score.name, backing, track,
      title:this.current?.title || get(scoreName) || score.name, artist:this.current?.artist,
      trackName:get(trackChoices)[track]?.name ?? '',
      updated: Date.now()
    };
    this.current = song;
    libraryStatus.set(tr('Saving locally…'));
    try {
      await saveSong(song,score,audio,true);
      if (this.current===song && song.artist!==undefined) this.select(song);
      if (this.current===song) libraryStatus.set(tr('✓ Saved locally'));
      this.revision.update(n=>n+1);
    } catch {
      if (this.current===song) libraryStatus.set(tr('Save failed. Check storage and connection.'));
    }
  }

}
