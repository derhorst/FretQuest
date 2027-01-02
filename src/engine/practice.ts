import type { Frame } from './analyzer.ts';
import type { FretPosition } from './fretboard.ts';
import type { MatchOptions, MatchResult } from './match.ts';

/** One step of a piece: the notes that have to sound together. */
export interface PracticeTarget<T = unknown> {
  /** Sounding MIDI notes. A target without notes (rest, muted strum) is skipped. */
  notes: ReadonlyArray<number>;
  /** Where the notes are written in the tablature, for display. */
  positions?: ReadonlyArray<FretPosition>;
  /** The notes follow from the previous ones without a new attack (hammer-on, pull-off, slide). */
  legato?: boolean;
  /** Seconds from the start of the piece at the written tempo. Required for the tempo mode. */
  time?: number;
  /** Seconds at the written tempo. */
  duration?: number;
  /** Text chord symbols allow free strumming. Tab chords still specify individual attacks. */
  strum?: 'symbol' | 'tab';
  /** Whatever the application wants to find again, e.g. the beat of the score. */
  data?: T;
}

/** The part of `GuitarAnalyzer` / `GuitarListener` that the practice modes need. */
export interface PracticeMatcher {
  matchAttack?(expected: ReadonlyArray<number | string>, options?: MatchOptions): MatchResult;
  match(expected: ReadonlyArray<number | string>, options?: MatchOptions): MatchResult;
}

export interface JudgeOptions extends Pick<MatchOptions, 'strict' | 'extraThreshold' | 'allowMissingDoubling'> {
  /** Ignore sustained partials for picked notes and strums when supported. Default true. */
  isolatePlucks?: boolean;
  /** Fraction of a chord's notes that must sound. Default 1. */
  minCoverage?: number;
  /** Pitch tolerance in cents. Applies to spectra, single-note pitch and legato. */
  tolerance?: number;
  /** Seconds after an attack before a single note is judged. Default 0.04. */
  noteSettle?: number;
  /**
   * Seconds after an attack before a chord is judged for good. Until then the low register is
   * not resolved well enough to tell, say, E minor from E major. Default 0.18.
   */
  chordSettle?: number;
  /** Seconds after an attack within which the target has to appear. */
  attemptWindow?: number;
}

function matchOptions({ minCoverage, tolerance, strict, extraThreshold, allowMissingDoubling }: JudgeOptions): MatchOptions {
  return { minCoverage, tolerance, strict, extraThreshold, allowMissingDoubling };
}

function pitchMatches(pitch: NonNullable<Frame['pitch']>, midi: number, options: JudgeOptions): boolean {
  return pitch.midi === midi && (options.tolerance === undefined || Math.abs(pitch.cents) <= options.tolerance);
}

type Verdict = 'right' | 'wrong';

/** Judges one attack against the notes it is supposed to bring. */
class Attack {
  readonly start: number;
  /** Expected notes that were not found in the last comparison. */
  missing: number[];
  private readonly notes: ReadonlyArray<number>;
  private readonly ringing: number | null;
  private readonly matcher: PracticeMatcher;
  private readonly options: JudgeOptions;
  private readonly window: number;
  private readonly harmony?: Set<number>;
  private right = 0;
  private everRight = false;
  private provisional = false;
  private wrong: number | null = null;
  private wrongFrames = 0;
  private pluckLevel = -Infinity;
  private verifiedAttack?: boolean;
  private readonly heard = new Map<number, number>();
  private frames = 0;

  /** `ringing` is the pitch that sounded before the attack and may simply ring on. */
  constructor(notes: ReadonlyArray<number>, start: number, ringing: number | null, matcher: PracticeMatcher, options: JudgeOptions, window: number, accompaniment = false) {
    if (accompaniment && notes.length >= 3) this.harmony = new Set(notes.map(n => n % 12));
    this.notes = notes;
    this.start = start;
    this.ringing = ringing;
    this.matcher = matcher;
    this.options = options;
    this.window = window;
    this.missing = [...notes];
  }

  /** Feeds the next frame. Returns the verdict once there is one. */
  update(frame: Frame): Verdict | null {
    const noteSettle = this.options.noteSettle ?? 0.04;
    const chordSettle = this.options.chordSettle ?? 0.18;
    const age = frame.time - this.start;
    const single = this.notes.length === 1;
    if (age >= chordSettle) {
      this.frames++;
      for (const note of frame.notes) if (!note.ringing) this.heard.set(note.midi, (this.heard.get(note.midi) ?? 0) + 1);
    }
    let right = false;
    if (single && this.options.isolatePlucks !== false && this.matcher.matchAttack) {
      // Wait until the analysis window contains the new attack, then ignore
      // sustained partials even if the old string dominates the pitch estimate.
      if(age>=Math.max(noteSettle,.07)){
        const result=this.matcher.matchAttack(this.notes,{
          strict: true, verifyAttack: true, tolerance: this.options.tolerance, extraThreshold: this.options.extraThreshold
        });
        const fresh = this.verifyPick(result, frame, age, noteSettle);
        right=fresh && (result.hit || (!frame.polyphonic && !!frame.pitch && frame.pitch.clarity>.9 &&
          pitchMatches(frame.pitch,this.notes[0],this.options) && !result.extra.length));
        if(fresh && !right && result.extra.length){
          const heard=result.extra[0].midi;
          this.wrongFrames=this.wrong===heard ? this.wrongFrames+1 : 1;
          this.wrong=heard;
        }else this.wrongFrames=0;
      }
    } else if (single) {
      // A string that rang before the attack and still dominates says nothing about what was
      // just played; then, as with no clear pitch at all, the spectrum has to decide.
      const pitch = frame.pitch && (frame.pitch.midi === this.notes[0] || frame.pitch.midi !== this.ringing) ? frame.pitch : null;
      if (pitch) {
        if (age >= noteSettle) {
          right = pitchMatches(pitch, this.notes[0], this.options);
          if (!right) {
            this.wrongFrames = this.wrong === pitch.midi ? this.wrongFrames + 1 : 1;
            this.wrong = pitch.midi;
          }
        }
      } else if (age >= chordSettle) {
        right = this.matches();
      }
    } else if (this.harmony) {
      if (age >= 0.09) right = this.matchesHarmony(frame, age >= chordSettle, age <= chordSettle + 0.06);
    } else if (age >= chordSettle) {
      right = this.matches(true, age <= chordSettle + 0.06);
    } else if (age >= 0.06) {
      // A first impression, in case the next attack comes before the chord has settled.
      this.provisional = this.matches(false, true);
    }
    if (right) this.everRight = true;
    this.right = right ? this.right + 1 : 0;

    if (this.right >= 2) return 'right';
    if (age > this.window || (single && this.wrongFrames >= 5 && age >= 0.12)) return 'wrong';
    return null;
  }

  /** The verdict when the next attack arrives before this one was decided. */
  cut(): Verdict {
    return this.everRight || (this.notes.length > 1 && this.provisional) ? 'right' : 'wrong';
  }

  hasEvidence(){
    return this.notes.length===1 ? this.wrongFrames>=3||this.heardNotes().some(n=> (this.heard.get(n)??0)>=3)
      : this.heardNotes().length>0||this.missing.length<this.notes.length;
  }

  get isRelease(): boolean {
    return this.verifiedAttack === false;
  }

  // A mute can briefly expose a note from the previous chord. A real wrong
  // pick must survive the initial transient. Later drift cannot confirm it.
  private verifyPick(result: MatchResult, frame: Frame, age: number, settle: number): boolean {
    if (result.freshAttack === undefined) return true;
    this.pluckLevel = Math.max(this.pluckLevel, frame.levelDb);
    this.verifiedAttack ??= false;
    if (!result.freshAttack || frame.levelDb < this.pluckLevel - 9) return false;
    if (age > Math.max(0.16, settle + 0.08)) return this.verifiedAttack;
    if (age >= 0.12 && (result.hit || result.extra.length || frame.pitch)) this.verifiedAttack = true;
    return true;
  }

  /** What sounded instead, as far as it could be made out. */
  heardNotes(): number[] {
    if (this.notes.length === 1 && this.wrong !== null) return [this.wrong];
    return [...this.heard]
      .filter(([, count]) => count >= this.frames / 2)
      .map(([midi]) => midi)
      .sort((a, b) => a - b);
  }

  private matchesHarmony(frame: Frame, settled: boolean, verifyAttack: boolean): boolean {
    const expected = this.harmony!;
    const options = matchOptions(this.options);
    const full = this.matcher.match(this.notes, options);
    const fresh = this.isolated(options, settled, verifyAttack) ?? full;
    const classes = (result: MatchResult) => new Set(result.notes.filter(n => n.present).map(n => n.midi % 12));
    const present = classes(full);
    this.missing = full.notes.filter(n => !present.has(n.midi % 12)).map(n => n.midi);
    // A held chord alone cannot earn another hit. Octave doublings are optional.
    if (fresh.freshAttack === false || this.isRelease || classes(fresh).size < 2) return false;
    // Octave doublings are allowed. Only penalize newly struck foreign tones.
    if (options.strict && fresh.extra.some(n => !expected.has(n.midi % 12))) return false;
    const heard = frame.chord?.pitchClasses;
    // The smoothed name can still belong to the previous chord during a
    // change. It also can't verify intonation within a narrow pitch window.
    const useName = settled && (options.tolerance === undefined || options.tolerance >= 50);
    if (useName && heard?.length === expected.size && heard.every(pc => expected.has(pc))) return true;
    return present.size === expected.size;
  }

  private isolated(options: MatchOptions, settled: boolean, verifyAttack: boolean): MatchResult | undefined {
    if (this.options.isolatePlucks === false || !this.matcher.matchAttack) return;
    const result = this.matcher.matchAttack(this.notes, { ...options, verifyAttack });
    if (settled && verifyAttack && (result.hit || result.freshAttack !== undefined)) {
      this.verifiedAttack ||= result.freshAttack ?? result.hit;
    }
    return result;
  }

  private matches(settled = true, verifyAttack = false): boolean {
    const options = matchOptions(this.options);
    const result = this.isolated(options, settled, verifyAttack) ?? this.matcher.match(this.notes, options);
    // Name absent chord tones using the whole sustained sound. A shared
    // partial masked by another string is not necessarily a missing finger.
    if (settled && !result.hit) {
      const audible = this.options.isolatePlucks !== false && this.matcher.matchAttack
        ? this.matcher.match(this.notes, options) : result;
      this.missing = audible.notes.filter(note => !note.present).map(note => note.midi);
    }
    return result.hit && !this.isRelease;
  }
}

/** Does a target sound right now, without regard to how it started? Used for legato targets. */
function sounds(target: PracticeTarget, frame: Frame, matcher: PracticeMatcher, options: JudgeOptions, settled: boolean): boolean {
  if (target.notes.length === 1 && frame.pitch) return pitchMatches(frame.pitch, target.notes[0], options);
  return settled && matcher.match(target.notes, matchOptions(options)).hit;
}

// ------------------------------------------------------------------ wait mode

export type PracticeEvent<T = unknown> =
  | {
      type: 'hit';
      index: number;
      target: PracticeTarget<T>;
      time: number;
      /** How many attacks it took, 1 = right the first time. */
      attempts: number;
    }
  | {
      type: 'miss';
      index: number;
      target: PracticeTarget<T>;
      time: number;
      /** MIDI notes that sounded instead, as far as they could be made out. */
      heard: number[];
      /** Expected notes that did not sound. */
      missing: number[];
    }
  | { type: 'finished'; time: number; hits: number; misses: number };

/** `attemptWindow` defaults to 0.6 seconds here. */
export interface WaitModeOptions extends JudgeOptions {
  /** Ignore an inconclusive attack and request another one without a penalty. */
  onUnclear?:()=>void;
}

/**
 * Practice without a clock: the piece waits at each target until it has been played. Feed it
 * every frame; it answers with a `hit` when the current target sounded after a fresh attack, and
 * with a `miss` when an attack brought something else.
 *
 * Single notes are judged by the pitch detector, which is fast and tells octaves apart. Chords,
 * and single notes over ringing strings, are judged by `match`.
 */
export class WaitModePractice<T = unknown> {
  readonly targets: ReadonlyArray<PracticeTarget<T>>;
  hits = 0;
  misses = 0;
  private readonly matcher: PracticeMatcher;
  private readonly options: WaitModeOptions;
  private position = 0;
  private attempts = 0;
  private attack: Attack | null = null;
  private fretRelease?: { levelDb: number; spread: number };
  private lastHit = -Infinity;
  private legatoFrames = 0;
  private previousPitch: number | null = null;
  private done = false;

  constructor(matcher: PracticeMatcher, targets: ReadonlyArray<PracticeTarget<T>>, options: WaitModeOptions = {}) {
    this.matcher = matcher;
    this.targets = targets;
    this.options = options;
    this.seek(0);
  }

  /** Index of the target that is waited for; `targets.length` once the piece is finished. */
  get index(): number {
    return this.position;
  }

  get current(): PracticeTarget<T> | null {
    return this.targets[this.position] ?? null;
  }

  get finished(): boolean {
    return this.position >= this.targets.length;
  }

  /** Jumps to a target (the next playable one from `index`) without touching the score. */
  seek(index: number): void {
    this.position = Math.max(0, index);
    this.skipEmpty();
    this.attack = null;
    this.fretRelease = undefined;
    this.lastHit = -Infinity;
    this.attempts = 0;
    this.legatoFrames = 0;
    this.previousPitch = null;
    this.done = false;
  }

  reset(): void {
    this.hits = 0;
    this.misses = 0;
    this.seek(0);
  }

  process(frame: Frame): PracticeEvent<T>[] {
    const events: PracticeEvent<T>[] = [];
    const target = this.current;
    if (!target) {
      if (!this.done) {
        this.done = true;
        events.push({ type: 'finished', time: frame.time, hits: this.hits, misses: this.misses });
      }
      return events;
    }
    if (frame.onset) {
      // A fret change immediately followed by the strum, or several string
      // contacts in that strum, can trigger more than one onset before we
      // have a settled chord to evaluate. Count these as one attempt.
      const unsettled = this.attack && target.notes.length >= 3 &&
        frame.time - this.attack.start < (this.options.chordSettle ?? 0.18);
      if (this.attack?.isRelease || unsettled || this.fretRelease) this.attempts--;
      // Lifting a finger can sound the lower fret *before* the player picks
      // it. Only check this on a ringing string that should be picked again.
      const previous = this.targets[this.position - 1];
      const from = previous?.positions?.[0], to = target.positions?.[0];
      this.fretRelease = !target.legato && from && to && from.string === to.string && from.fret > to.fret &&
        previous.notes.length === 1 && target.notes.length === 1 && this.lastHit !== -Infinity &&
        this.previousPitch === previous.notes[0] && frame.pickSpread !== undefined
        ? { levelDb: frame.levelDb, spread: 0 } : undefined;
      this.attack = new Attack(target.notes, frame.time, this.previousPitch, this.matcher, this.options, this.options.attemptWindow ?? 0.6);
      this.attempts++;
    }
    this.previousPitch = frame.pitch?.midi ?? null;
    const attack = this.attack;

    if (!attack) {
      // Without an attack only a legato target can be reached: it grows out of the previous one.
      const settled = frame.time - this.lastHit >= (this.options.chordSettle ?? 0.18);
      if (target.legato && sounds(target, frame, this.matcher, this.options, settled)) {
        if (++this.legatoFrames >= 2) {
          this.attempts++;
          this.advance(frame, events);
        }
      } else {
        this.legatoFrames = 0;
      }
      return events;
    }

    const verdict = attack.update(frame);
    if (this.fretRelease) {
      // A quiet pick still excites many treble bins. A lift tends to change
      // just the harmonics and lose energy as the old note leaves the window.
      const age = frame.time - attack.start;
      const lift = this.fretRelease;
      // The short pick transient can straddle two analysis hops.
      if (age <= 0.025) lift.spread += frame.pickSpread ?? 0;
      if (lift.spread >= 0.45) this.fretRelease = undefined;
      else if (age >= 0.08 || verdict) {
        this.fretRelease = undefined;
        if (frame.levelDb < lift.levelDb - 3) {
          this.attack = null;
          this.attempts--;
          return events;
        }
      }
    }
    if (verdict === 'right') {
      this.advance(frame, events);
    } else if (verdict === 'wrong') {
      this.attack = null;
      if (attack.isRelease) {
        this.attempts--;
        return events;
      }
      if(this.options.onUnclear&&!attack.hasEvidence()){
        this.attempts--;
        this.options.onUnclear();
        return events;
      }
      this.misses++;
      const missing = target.notes.length === 1 ? [...target.notes] : attack.missing;
      events.push({ type: 'miss', index: this.position, target, time: frame.time, heard: attack.heardNotes(), missing });
    }
    return events;
  }

  private advance(frame: Frame, events: PracticeEvent<T>[]): void {
    const target = this.targets[this.position];
    events.push({ type: 'hit', index: this.position, target, time: frame.time, attempts: this.attempts });
    this.hits++;
    this.lastHit = frame.time;
    this.position++;
    this.skipEmpty();
    this.attack = null;
    this.attempts = 0;
    this.legatoFrames = 0;
    if (this.finished) {
      this.done = true;
      events.push({ type: 'finished', time: frame.time, hits: this.hits, misses: this.misses });
    }
  }

  private skipEmpty(): void {
    while (this.position < this.targets.length && this.targets[this.position].notes.length === 0) this.position++;
  }
}

// ------------------------------------------------------------------ tempo mode

/** How a target went: struck right (on time, early or late), struck wrong, or not struck. */
export type TempoResult = 'onTime' | 'early' | 'late' | 'wrong' | 'missed';

export type TempoEvent<T = unknown> =
  | {
      type: 'hit';
      index: number;
      target: PracticeTarget<T>;
      /** Position in the piece at which the attack came, in seconds. */
      time: number;
      /** Seconds the attack was off, as the player experienced them; negative is early. */
      offset: number;
      timing: 'onTime' | 'early' | 'late';
    }
  | { type: 'wrong'; index: number; target: PracticeTarget<T>; time: number; offset: number; heard: number[]; missing: number[] }
  | { type: 'missed'; index: number; target: PracticeTarget<T>; time: number }
  | { type: 'extra'; time: number; heard: number[] }
  | { type: 'finished'; time: number; stats: TempoStats };

export interface TempoStats {
  onTime: number;
  early: number;
  late: number;
  wrong: number;
  missed: number;
  /** Attacks that belonged to no target. */
  extra: number;
  /** Mean of the offsets of all right notes in seconds; negative means the player rushes. */
  meanOffset: number;
}

export interface TempoModeOptions extends JudgeOptions {
  /** Optional, unranked practice only. Inconclusive attacks can be left unscored. */
  neutralIfUnclear?:()=>boolean;
  /** Seconds around a target within which an attack counts as an attempt at it. Default 0.25. */
  window?: number;
  /** Seconds within which a right note is on time. Default 0.09. */
  onTime?: number;
  /** Let a closer attack replace unconfirmed early fret noise until the on-time window ends. */
  allowChangeNoise?: boolean;
}

/**
 * Practice against a clock. The targets need a `time`; with every frame the caller says where in
 * the piece that frame lies (`songTime`, seconds on the targets' time axis) and how fast the
 * piece is running. An attack is taken as an attempt at the nearest open target within the
 * window and judged like in the wait mode; a target nobody struck is `missed`, an attack that
 * belongs to no target is `extra`.
 *
 * Windows and offsets are in the player's own seconds: at half speed a note may still be 90 ms
 * off, not 180.
 */
export class TempoModePractice<T = unknown> {
  readonly targets: ReadonlyArray<PracticeTarget<T>>;
  /** One entry per target, null while it is open. */
  readonly results: Array<TempoResult | null>;
  private readonly matcher: PracticeMatcher;
  private readonly options: TempoModeOptions;
  private readonly taken: boolean[];
  private readonly offsets: Array<number | null>;
  private extras = 0;
  private cursor = 0;
  private attack: { judge: Attack; index: number; songTime: number; pendingWrong?: boolean } | null = null;
  private stray: { start: number; songTime: number; pitches: Map<number, number>; confirmed: boolean } | null = null;
  private chordSounding = false;
  private legato: { index: number; frames: number } | null = null;
  private lastAttack = -Infinity;
  private previousPitch: number | null = null;
  private done = false;

  constructor(matcher: PracticeMatcher, targets: ReadonlyArray<PracticeTarget<T>>, options: TempoModeOptions = {}) {
    for (const target of targets) if (target.time === undefined) throw new RangeError('The tempo mode needs a time on every target');
    this.matcher = matcher;
    this.targets = targets;
    this.options = options;
    this.results = targets.map(() => null);
    this.taken = targets.map(() => false);
    this.offsets = targets.map(() => null);
  }

  get stats(): TempoStats {
    const count = (result: TempoResult) => this.results.filter((entry) => entry === result).length;
    const offsets = this.offsets.filter((offset): offset is number => offset !== null);
    return {
      onTime: count('onTime'),
      early: count('early'),
      late: count('late'),
      wrong: count('wrong'),
      missed: count('missed'),
      extra: this.extras,
      meanOffset: offsets.length ? offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length : 0,
    };
  }

  /** Continues at a position in the piece; everything from there on is open again. */
  seek(songTime: number): void {
    this.cursor = this.targets.findIndex((target) => target.time! >= songTime - 1e-6);
    if (this.cursor < 0) this.cursor = this.targets.length;
    for (let i = this.cursor; i < this.targets.length; i++) {
      this.results[i] = null;
      this.taken[i] = false;
      this.offsets[i] = null;
    }
    this.attack = null;
    this.stray = null;
    this.chordSounding = false;
    this.legato = null;
    this.previousPitch = null;
    this.done = false;
  }

  reset(): void {
    this.extras = 0;
    this.lastAttack = -Infinity;
    this.seek(-Infinity);
  }

  /** Score a scripted demo using its known MIDI input, independent of audio recognition. */
  demoAttack(index: number, heard: readonly number[], songTime: number, speed = 1): TempoEvent<T>[] {
    const target = this.targets[index];
    if (!target?.notes.length || this.taken[index] || this.done) return [];
    const events: TempoEvent<T>[] = [];
    this.taken[index] = true;
    const missing = target.notes.filter(note => !heard.includes(note));
    if (!heard.length || Math.abs(songTime - target.time!) > (this.options.window ?? .25) * speed) {
      this.results[index] = 'missed';
      events.push({ type:'missed', index, target, time:target.time! });
    } else {
      const wrong = missing.length || heard.some(note => !target.notes.includes(note));
      this.resolve(index, wrong ? 'wrong' : 'right', songTime, speed, [...heard], missing, events);
    }
    return events;
  }

  process(frame: Frame, songTime: number, speed = 1): TempoEvent<T>[] {
    const events: TempoEvent<T>[] = [];
    const { targets, options } = this;
    const reach = (options.window ?? 0.25) * speed;

    // Estimated chord lengths leave more room for a late strum, without
    // pulling an earlier rhythm stroke into the following chord change.
    const lateReach = (target: PracticeTarget) => target.strum === 'symbol' && options.window === undefined
      ? Math.max(reach, Math.min(0.4 * speed, (target.duration ?? 0) / 3)) : reach;
    const onTime = Math.min(reach, (options.onTime ?? 0.09) * speed);
    const canRetry = (attempt: NonNullable<typeof this.attack>) => {
      const beat = targets[attempt.index].time!;
      return options.allowChangeNoise && attempt.songTime < beat - onTime && songTime <= beat + onTime;
    };

    if (frame.onset) {
      // A release may have provisionally claimed the beat. Reopen it before
      // finding the nearest target so the real pick keeps its own timing.
      if (this.attack?.judge.isRelease && this.attack.judge.cut() === 'wrong') this.releaseTarget();
      let index = this.nearestOpen(songTime, reach, false, lateReach);
      const open = this.attack;
      // A strum takes a moment and can be reported as two attacks. The second one belongs to
      // the same chord unless another target is closer to it.
      const sameStrum =
        open !== null &&
        frame.time - open.judge.start < 0.12 &&
        (index < 0 || Math.abs(targets[index].time! - songTime) > Math.abs(targets[open.index].time! - songTime));
      // A fret change can trigger an onset before the actual pick. Keep an
      // already matched early note, and never steal a closer adjacent beat.
      const retry = open && open.judge.cut() === 'wrong' &&
        ((canRetry(open) && Math.abs(songTime - targets[open.index].time!) < targets[open.index].time! - open.songTime) ||
          (targets[open.index].strum && !sameStrum && songTime - targets[open.index].time! <= lateReach(targets[open.index]))) &&
        (index < 0 || Math.abs(songTime - targets[open.index].time!) < Math.abs(songTime - targets[index].time!));
      if (retry || !sameStrum) {
        if (retry) index = open.index;
        // The next attack ends the judging of the previous one.
        if (open && !retry) this.finish(open.judge.cut(), speed, events);
        if (this.stray) this.reportStray(frame, events);
        if (index >= 0) {
          this.taken[index] = true;
          const judge = new Attack(targets[index].notes, frame.time, this.previousPitch, this.matcher, options, options.attemptWindow ?? 0.35, !!targets[index].strum);
          this.attack = { judge, index, songTime };
        } else if (!this.done && frame.time - this.lastAttack > 0.15 && !this.inAccompaniment(songTime)) {
          // Once the piece is over, whatever is played no longer counts.
          const verify = this.chordSounding && options.isolatePlucks !== false && !!this.matcher.matchAttack;
          this.stray = { start: frame.time, songTime, pitches: new Map(), confirmed: !verify };
        }
        this.lastAttack = frame.time;
      }
    }
    this.previousPitch = frame.pitch?.midi ?? null;
    this.chordSounding = frame.notes.length > 1;

    if (this.attack) {
      const verdict = this.attack.pendingWrong ? 'wrong' : this.attack.judge.update(frame);
      if (verdict === 'wrong' && canRetry(this.attack)) this.attack.pendingWrong = true;
      else if (verdict) this.finish(verdict, speed, events);
    }

    if (this.stray) {
      if (frame.pitch) this.stray.pitches.set(frame.pitch.midi, (this.stray.pitches.get(frame.pitch.midi) ?? 0) + 1);
      const age = frame.time - this.stray.start;
      // Between beats there is no target. Verify the pitches we actually hear
      // so touching ringing strings cannot deduct points for an extra pick.
      if (!this.stray.confirmed && age >= 0.095 && age <= 0.14) {
        const pitches = frame.pitch && !frame.polyphonic ? [frame.pitch.midi] : frame.notes.map(n => n.midi);
        this.stray.confirmed = pitches.some(midi => {
          const result = this.matcher.matchAttack!([midi], { verifyAttack: true });
          return result.hit && result.freshAttack !== false;
        });
      }
      if (age >= 0.15) this.reportStray(frame, events);
    }

    // A legato target needs no attack: it is there when it sounds around its time.
    if (!this.attack) {
      const index = this.nearestOpen(songTime, reach, true);
      if (index >= 0 && sounds(targets[index], frame, this.matcher, options, frame.time - this.lastAttack >= (options.chordSettle ?? 0.18))) {
        this.legato = this.legato?.index === index ? { index, frames: this.legato.frames + 1 } : { index, frames: 1 };
        if (this.legato.frames >= 2) {
          this.taken[index] = true;
          this.resolve(index, 'right', songTime, speed, [], [], events);
          this.legato = null;
        }
      } else {
        this.legato = null;
      }
    }

    while (this.cursor < targets.length && targets[this.cursor].time! + lateReach(targets[this.cursor]) < songTime) {
      const index = this.cursor++;
      if (this.taken[index] || targets[index].notes.length === 0) continue;
      this.taken[index] = true;
      this.results[index] = 'missed';
      events.push({ type: 'missed', index, target: targets[index], time: targets[index].time! });
    }

    if (!this.done && this.cursor >= targets.length && !this.attack && !this.stray) {
      this.done = true;
      events.push({ type: 'finished', time: songTime, stats: this.stats });
    }
    return events;
  }

  /**
   * Ends the run, e.g. when the playback has reached the end: an attack that is still being
   * judged is decided on what is known so far, and every target that is left counts as missed.
   */
  end(speed = 1, until = Infinity): TempoEvent<T>[] {
    const events: TempoEvent<T>[] = [];
    if (this.attack) this.finish(this.attack.judge.cut(), speed, events);
    this.stray = null;
    for (let index = this.cursor; index < this.targets.length; index++) {
      if (this.targets[index].time! >= until) break;
      if (this.taken[index] || this.targets[index].notes.length === 0) continue;
      this.taken[index] = true;
      this.results[index] = 'missed';
      events.push({ type: 'missed', index, target: this.targets[index], time: this.targets[index].time! });
    }
    // At a loop boundary only settle the outgoing phrase. The caller seeks
    // back to the start, and the rest of the song is still unplayed.
    if (Number.isFinite(until)) return events;
    this.cursor = this.targets.length;
    if (!this.done) {
      this.done = true;
      const last = this.targets[this.targets.length - 1];
      events.push({ type: 'finished', time: last ? last.time! : 0, stats: this.stats });
    }
    return events;
  }

  private inAccompaniment(time: number): boolean {
    for (let i = this.cursor; i >= 0; i--) {
      const t = this.targets[i];
      if (!t || t.time! > time) continue;
      return t.strum === 'symbol' && time < t.time! + (t.duration ?? 0);
    }
    return false;
  }

  private reportStray(frame: Frame, events: TempoEvent<T>[]): void {
    const stray = this.stray!;
    this.stray = null;
    if (!stray.confirmed) return;
    const likeliest = [...stray.pitches].sort((a, b) => b[1] - a[1])[0];
    const heard = likeliest ? [likeliest[0]] : frame.notes.filter((note) => !note.ringing).map((note) => note.midi);
    if(!heard.length&&this.options.neutralIfUnclear?.())return;
    this.extras++;
    events.push({ type: 'extra', time: stray.songTime, heard });
  }

  /** The open target closest to `songTime` within reach; with `legato` only targets that need no attack. */
  private nearestOpen(songTime: number, reach: number, legato = false, lateReach = (_: PracticeTarget) => reach): number {
    let best = -1;
    for (let i = this.cursor; i < this.targets.length; i++) {
      const target = this.targets[i];
      if (target.time! > songTime + reach) break;
      if (this.taken[i] || target.notes.length === 0 || songTime - target.time! > lateReach(target)) continue;
      if (legato && !target.legato) continue;
      if (best < 0 || Math.abs(target.time! - songTime) < Math.abs(this.targets[best].time! - songTime)) best = i;
    }
    return best;
  }

  private releaseTarget(): void {
    const {index} = this.attack!;
    this.taken[index] = false;
    // The cursor may already have passed a late attack during analysis.
    // Normal expiry (or end) must still count an unplayed note exactly once.
    this.cursor = Math.min(this.cursor, index);
    this.attack = null;
  }

  private finish(verdict: Verdict, speed: number, events: TempoEvent<T>[]): void {
    const { judge, index, songTime } = this.attack!;
    if (verdict === 'wrong' && judge.isRelease) return this.releaseTarget();
    this.attack = null;
    const target = this.targets[index];
    if(verdict==='wrong'&&!judge.hasEvidence()&&this.options.neutralIfUnclear?.())return;
    this.resolve(index, verdict, songTime, speed, judge.heardNotes(), target.notes.length === 1 ? [...target.notes] : judge.missing, events);
  }

  private resolve(index: number, verdict: Verdict, songTime: number, speed: number, heard: number[], missing: number[], events: TempoEvent<T>[]): void {
    const target = this.targets[index];
    const offset = (songTime - target.time!) / speed;
    if (verdict === 'wrong') {
      this.results[index] = 'wrong';
      events.push({ type: 'wrong', index, target, time: songTime, offset, heard, missing });
      return;
    }
    const timing = Math.abs(offset) <= (this.options.onTime ?? 0.09) ? 'onTime' : offset < 0 ? 'early' : 'late';
    this.results[index] = timing;
    this.offsets[index] = offset;
    events.push({ type: 'hit', index, target, time: songTime, offset, timing });
  }
}
