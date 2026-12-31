/**
 * Ties the position of the piece, as the player reports it, to the clock of the audio context
 * that stamps the microphone frames.
 *
 * The player reports its position in events that reach the page a little late, by an amount
 * that jitters. A report can be late but never early, so of the recent reports the one that
 * implies the earliest start of the piece is the closest to the truth.
 */
export class SongClock {
  /** Playback speed: seconds of the piece per second of real time. */
  speed = 1;

  // alphaTab uses milliseconds at the current playback speed for position events
  // and seeks. Our targets, loops and microphone clock use original song seconds.
  fromMidi(milliseconds:number){return milliseconds*this.speed/1000;}
  toMidi(seconds:number){return seconds*1000/this.speed;}
  private reports: Array<{ at: number; start: number }> = [];
  private start: number | null = null;
  private lastSong = -1;

  /** Forgets everything, e.g. after a seek, a pause or a change of speed. */
  reset(): void {
    this.reports = [];
    this.start = null;
    this.lastSong = -1;
  }

  /** `song`: reported position of the piece in seconds; `contextTime`: the audio context clock now. */
  update(song: number, contextTime: number): void {
    // A position that does not advance (count-in, pause) says nothing about the mapping.
    const advancing = song > this.lastSong + 1e-4;
    const jumpedBack = song < this.lastSong - 0.05;
    this.lastSong = song;
    if (jumpedBack) this.reports = [];
    if (!advancing && !jumpedBack) return;
    this.reports.push({ at: contextTime, start: contextTime - song / this.speed });
    while (this.reports.length > 1 && contextTime - this.reports[0].at > 4) this.reports.shift();
    this.start = Math.min(...this.reports.map((report) => report.start));
  }

  get ready(): boolean {
    return this.start !== null;
  }

  /** Position of the piece at a time of the audio context, or null while the mapping is unknown. */
  songAt(contextTime: number): number | null {
    return this.start === null ? null : (contextTime - this.start) * this.speed;
  }

  /** Time of the audio context at which the piece reaches `song`. */
  contextTimeAt(song: number): number | null {
    return this.start === null ? null : this.start + song / this.speed;
  }
}
