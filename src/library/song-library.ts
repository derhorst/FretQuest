import {tr} from '../i18n/i18n.ts';
import {get} from 'svelte/store';
import {scoreDetails,scoreName,trackChoices,libraryStatus} from '../playback/practice-state.ts';
import {songInfo} from './song-meta.ts';
import { saveSong, songKey, type Song, type Backing } from './song-store.ts';
import {withSource} from './song-sources.ts';

export class SongLibrary {
  private current?:Song;
  get entry(){return this.current;}
  get active() { return !!this.current; }

  select(song:Song) {
    this.current=song;
    scoreDetails.set(songInfo(song));
  }

  clear() {
    this.current = undefined;
    libraryStatus.set('');
  }

  async remember(score: File, scoreId: string, track: number, backing?: Backing, audio?: File,details?:Song['details'],capoOverride?:number) {
    const current=this.current?.scoreId===scoreId?this.current:undefined;
    const linked=current&&withSource(current,backing);
    const song: Song = {
      workId:this.current?.workId??scoreId,parentScoreId:this.current?.parentScoreId,
      key: linked?.key??songKey(scoreId,backing), scoreId, name:score.name, backing, track,
      alternates:linked?.alternates,
      title:this.current?.title || get(scoreName) || score.name, artist:this.current?.artist,
      trackName:get(trackChoices)[track]?.name ?? '',
      details,capoOverride,updated: Date.now()
    };
    this.current = song;
    libraryStatus.set(tr('Saving locally…'));
    try {
      await saveSong(song,score,audio,true);
      if (this.current===song && song.artist!==undefined) this.select(song);
      if (this.current===song) libraryStatus.set(tr('✓ Saved locally'));
    } catch {
      if (this.current===song) libraryStatus.set(tr('Save failed. Check storage and connection.'));
    }
  }

}
