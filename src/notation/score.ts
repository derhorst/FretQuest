import {estimatedScores,untimedChords} from './text-score.ts';
import {scoreLabels} from './picked-chords.ts';
import {tr} from '../i18n/i18n.ts';
import type { GripNote } from '../shared/fingering.ts';
import * as alphaTab from '@coderline/alphatab';
import { Fretboard, identifyChord, type FretPosition, type PracticeTarget } from 'fretted';

type Score = alphaTab.model.Score;
type Staff = alphaTab.model.Staff;
type Beat = alphaTab.model.Beat;

export interface TrackInfo {
  index: number;
  name: string;
  /** Tracks with a tablature: stringed and not percussion. Only those can be practised. */
  playable: boolean;
  strings: number;
}

/** A target that knows which beat of the score it came from. */
export interface ScoreTarget extends PracticeTarget<Beat> {
  data: Beat;
  /** Keep unisons on different strings even when pitch matching merges them. */
  grip?: GripNote[];
  /** Name of the sounding chord, for targets that form one. */
  chord?: string;
  /** Written position and length in MIDI ticks. */
  tick: number;
  durationTicks: number;
  /** Start of this occurrence, including rests before the first attack. */
  barTime?: number;
  barEnd?: number;
  leadTime?: number;
}

const TICKS_PER_QUARTER = 960;

export function listTracks(score: Score): TrackInfo[] {
  return score.tracks.map((track, index) => {
    const staff = track.staves[0];
    const playable = Boolean(staff) && staff.isStringed && !staff.isPercussion;
    return { index, name: track.name || `${tr("Track ")}${index + 1}`, playable, strings: playable ? staff.tuning.length : 0 };
  });
}

/** The fretboard of a staff. alphaTab lists the strings from the highest, Fretted from the lowest. */
export function fretboardFor(staff: Staff, transpose=0): Fretboard {
  const offset=staff.capo+transpose;
  const capo=Math.max(0,Math.min(24,offset));
  const tuning=[...staff.tuning].reverse().map(n=>n+offset-capo);
  return new Fretboard({ tuning, capo, frets: 24 });
}

/**
 * Turns one staff into the list of things to play, in written order (repeats are not unrolled).
 *
 * - Notes that start together, in any voice, form one target.
 * - Tied notes ring on and are not struck again, so they add nothing; neither do rests.
 * - Dead notes have no pitch to check. A beat of nothing else becomes an empty target, which
 *   the practice modes skip.
 * - A beat reached by hammer-on, pull-off or legato slide is marked `legato`.
 */
export function targetsFor(score: Score, trackIndex: number, staffIndex = 0, transpose=0): ScoreTarget[] {
  const staff = score.tracks[trackIndex]?.staves[staffIndex];
  if (!staff) return [];
  const seconds = tempoMap(score);
  const byStart = new Map<number, { beat: Beat; notes: Map<number, FretPosition>; grip: GripNote[]; legato: boolean; percussive: boolean; end: number }>();

  for (const bar of staff.bars) {
    for (const voice of bar.voices) {
      if (voice.isEmpty) continue;
      for (const beat of voice.beats) {
        if (beat.isRest) continue;
        const struck = beat.notes.filter((note) => !note.isTieDestination);
        if (struck.length === 0) continue;
        const start = beat.absolutePlaybackStart;
        let entry = byStart.get(start);
        if (!entry) {
          entry = { beat, notes: new Map(), grip: [], legato: true, percussive: false, end: start };
          byStart.set(start, entry);
        }
        entry.end = Math.max(entry.end, start + beat.playbackDuration);
        for (const note of struck) {
          if (note.isDead) {
            entry.percussive = true;
            entry.legato = false;
            continue;
          }
          const legato = note.isHammerPullDestination || note.slideOrigin?.slideOutType === alphaTab.model.SlideOutType.Legato;
          if (!legato) entry.legato = false;
          const position = { string: note.string - 1, fret: note.fret };
          entry.notes.set(note.realValue, position);
          const finger = note.leftHandFinger;
          entry.grip.push(finger >= 0 && finger <= 4 ? { ...position, finger } : position);
        }
      }
    }
  }

  return [...byStart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([start, entry]) => {
      const notes = [...entry.notes.keys()].sort((a, b) => a - b);
      return {
        // Match the recording's pitches, keeping the written shapes and frets.
        notes: transpose ? notes.map(n=>n+transpose) : notes,
        grip: entry.grip,
        positions: notes.map((midi) => entry.notes.get(midi)!),
        legato: notes.length > 0 && entry.legato,
        time: seconds(start),
        duration: seconds(entry.end) - seconds(start),
        data: entry.beat,
        strum: entry.beat.chordId?.startsWith('sheet:') ? 'symbol' as const :
          estimatedScores.has(score) && notes.length >= 3 ? 'tab' as const : undefined,
        chord: entry.beat.chordId?.startsWith('sheet:') ? entry.beat.chord?.name : chordName(notes),
        tick: start,
        durationTicks: entry.end - start,
      };
    });
}

/** Three or more different notes are named as a chord, and so is a bare fifth. */
function chordName(notes: ReadonlyArray<number>): string | undefined {
  if (notes.length < 2) return undefined;
  const chord = identifyChord(notes);
  if (!chord || (new Set(notes.map((midi) => midi % 12)).size < 3 && chord.quality !== '5')) return undefined;
  return chord.symbol;
}

/**
 * Writes the chord names above the tablature: every chord that the file does not name itself
 * gets its name where it first appears and wherever it changes, and at the start of each bar.
 * The names are those of the sounding chords, so with a capo a G shape on fret 2 reads "A".
 * Call this before the score is rendered.
 */
export function annotateChords(score: Score, includePicking=true): void {
  score.tracks.forEach((track, trackIndex) => {
    const staff = track.staves[0];
    if (!staff || !staff.isStringed || staff.isPercussion) return;
    let previous = null as { name: string; bar: number } | null;
    for (const [target,name] of scoreLabels(targetsFor(score,trackIndex),includePicking)) {
      const beat = target.data;
      const bar = beat.voice.bar.index;
      const changed: boolean = previous === null || previous.name !== name || previous.bar !== bar;
      if (!beat.hasChord && changed) {
        const id = `fretted:${name}`;
        if (!staff.chords?.has(id)) {
          const chord = new alphaTab.model.Chord();
          chord.name = name;
          chord.showDiagram = false;
          chord.showFingering = false;
          staff.addChord(id, chord);
        }
        beat.chordId = id;
      }
      previous = { name, bar };
    }
  });
}

/**
 * The targets in the order and at the times at which the player performs them: repeats are
 * unrolled and the times follow alphaTab's own tempo map. Needs the tick lookup that alphaTab
 * builds for playback (`api.tickCache`).
 */
export function playbackTargetsFor(score: Score, trackIndex: number, lookup: alphaTab.midi.MidiTickLookup, transpose=0): ScoreTarget[] {
  const byBar = new Map<number, ScoreTarget[]>();
  for (const target of targetsFor(score, trackIndex, 0, transpose)) {
    const bar = target.data.voice.bar.index;
    if (!byBar.has(bar)) byBar.set(bar, []);
    byBar.get(bar)!.push(target);
  }
  const played: ScoreTarget[] = [];
  for (const [i,bar] of lookup.masterBars.entries()) {
    const barTime=lookup.tickToTime(bar.start,false)/1000;
    const barEnd=lookup.tickToTime(bar.end,false)/1000;
    const leadTime=i?lookup.tickToTime(lookup.masterBars[i-1].start,false)/1000:undefined;
    for (const target of byBar.get(bar.masterBar.index) ?? []) {
      const tick = bar.start + (target.tick - bar.masterBar.start);
      const time = lookup.tickToTime(tick) / 1000;
      played.push({ ...target, tick, time, barTime,barEnd,leadTime,
        duration: lookup.tickToTime(tick + target.durationTicks) / 1000 - time });
    }
  }
  return played;
}

/** Converts written ticks to seconds, following the tempo changes of the master bars. */
function tempoMap(score: Score): (tick: number) => number {
  const changes: Array<{ tick: number; bpm: number }> = [{ tick: 0, bpm: score.tempo }];
  for (const masterBar of score.masterBars) {
    for (const automation of masterBar.tempoAutomations) {
      changes.push({ tick: masterBar.start + automation.ratioPosition * masterBar.calculateDuration(), bpm: automation.value });
    }
  }
  changes.sort((a, b) => a.tick - b.tick);
  return (tick) => {
    let time = 0;
    for (let i = 0; i < changes.length && changes[i].tick < tick; i++) {
      const until = Math.min(tick, changes[i + 1]?.tick ?? Infinity);
      time += ((until - changes[i].tick) / TICKS_PER_QUARTER) * (60 / changes[i].bpm);
    }
    return time;
  };
}

/** Sounding notes in performance order. Percussion contributes only attacks. */
export function alignmentEvents(score: Score, lookup: alphaTab.midi.MidiTickLookup) {
  const events: import('../sync/align.ts').EventNote[] = [];
  for (const occurrence of lookup.masterBars) {
    for (const track of score.tracks) for (const staff of track.staves) {
      const bar = staff.bars[occurrence.masterBar.index];
      if (!bar) continue;
      for (const voice of bar.voices) for (const beat of voice.beats) {
        if (beat.isRest || !beat.notes.length) continue;
        const tick = occurrence.start + beat.absolutePlaybackStart - occurrence.masterBar.start;
        const time = lookup.tickToTime(tick,false)/1000;
        events.push({
          untimed:untimedChords.has(beat),
          time, duration:lookup.tickToTime(tick+beat.playbackDuration,false)/1000-time,
          notes:staff.isPercussion ? [] : beat.notes.filter(n=>!n.isDead).map(n=>n.realValue),
          attack:beat.notes.some(n=>!n.isTieDestination)
        });
      }
    }
  }
  return events;
}

/** A recording needs a time axis even when the browser cannot start the MIDI synthesizer. */
export function recordingTimeline(score:Score,settings:alphaTab.Settings){
  const midi=new alphaTab.midi.MidiFile();
  const generator=new alphaTab.midi.MidiFileGenerator(score,settings,new alphaTab.midi.AlphaSynthMidiFileHandler(midi));
  generator.generate();
  return generator.tickLookup;
}

export function timelineBars(lookup:alphaTab.midi.MidiTickLookup){
  const occurrences = new Map<number,number>();
  const bars = lookup.masterBars.map(bar => {
    const n = bar.masterBar.index + 1;
    const pass = (occurrences.get(n) ?? 0) + 1;
    occurrences.set(n,pass);
    return { label: tr('Bar ') + n + (pass > 1 ? ' · ' + pass : ''), time: lookup.tickToTime(bar.start,false)/1000 };
  });
  bars.push({ label:tr('End'), time: lookup.tickToTime(lookup.masterBars[lookup.masterBars.length-1].end,false)/1000 });
  return bars;
}
