import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fretboard, GuitarAnalyzer, TempoModePractice, noteName, parseNote, type PracticeTarget, type TempoEvent } from '../src/engine/index.ts';
import { playStrings } from './strings.ts';
import { mix, pluck, strum } from './synth.ts';

const sampleRate = 48000;
const board = new Fretboard();

type Part = { samples: Float32Array; at: number };

function note(name: string, at: number, duration = 0.4): Part {
  const samples = pluck(parseNote(name), { sampleRate, duration });
  const fade = Math.round(0.01 * sampleRate);
  for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
  return { samples, at };
}

function melody(names: string[], step: number, start = 0.5): PracticeTarget[] {
  return names.map((name, index) => ({ notes: name ? [parseNote(name)] : [], time: start + index * step }));
}

/** Plays `signal` while the piece runs at `speed`; the piece starts with the signal. */
function perform(targets: PracticeTarget[], signal: Float32Array, speed = 1, allowChangeNoise = false) {
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const practice = new TempoModePractice(analyzer, targets, {allowChangeNoise});
  const events: TempoEvent[] = [];
  for (let i = 0; i < signal.length; i += 128) {
    for (const frame of analyzer.push(signal.subarray(i, i + 128))) events.push(...practice.process(frame, frame.time * speed, speed));
  }
  const summary = events.map((event) => {
    if (event.type === 'hit') return `${event.index} ${event.timing}`;
    if (event.type === 'wrong') return `${event.index} wrong ${event.heard.map((midi) => noteName(midi)).join('+')}`;
    if (event.type === 'missed') return `${event.index} missed`;
    if (event.type === 'extra') return `extra ${event.heard.map((midi) => noteName(midi)).join('+')}`;
    return 'finished';
  });
  return { practice, events, summary };
}

function signalOf(parts: Part[], tail = 0.8): Float32Array {
  const end = Math.max(...parts.map((part) => part.at + part.samples.length / sampleRate)) + tail;
  return mix(parts, { sampleRate, duration: end });
}

test('notes played in time are on time', () => {
  const names = ['E2', 'G2', 'A2', 'B2', 'D3', 'E3', 'G3', 'A3'];
  const targets = melody(names, 0.5);
  const { summary, events, practice } = perform(targets, signalOf(names.map((name, index) => note(name, 0.5 + index * 0.5))));
  assert.deepEqual(summary, [...names.map((_, index) => `${index} onTime`), 'finished']);
  for (const event of events) if (event.type === 'hit') assert.ok(Math.abs(event.offset) < 0.03, `offset ${Math.round(event.offset * 1000)} ms`);
  assert.deepEqual(practice.results, names.map(() => 'onTime'));
  assert.equal(practice.stats.onTime, 8);
  assert.ok(Math.abs(practice.stats.meanOffset) < 0.03);
});

test('early, late, wrong, missed and extra notes are told apart', () => {
  const targets = melody(['E2', 'G2', 'A2', 'B2', 'D3', 'E3', 'G3'], 0.6);
  const at = (index: number) => 0.5 + index * 0.6;
  const { summary, events, practice } = perform(
    targets,
    signalOf([
      note('E2', at(0)),
      note('G2', at(1) + 0.15), // late
      note('A#2', at(2)), // wrong note
      // B2 is left out, and a stray note falls between the beats instead
      note('C3', at(3) + 0.3, 0.2),
      note('D3', at(4) - 0.15), // early
      note('E3', at(5)),
      note('G3', at(6)),
    ]),
  );
  assert.deepEqual(summary, ['0 onTime', '1 late', '2 wrong A#2', '3 missed', 'extra C3', '4 early', '5 onTime', '6 onTime', 'finished']);
  const late = events.find((event) => event.type === 'hit' && event.index === 1);
  assert.ok(late?.type === 'hit' && Math.abs(late.offset - 0.15) < 0.03);
  const early = events.find((event) => event.type === 'hit' && event.index === 4);
  assert.ok(early?.type === 'hit' && Math.abs(early.offset + 0.15) < 0.03);
  assert.deepEqual(practice.stats, { onTime: 3, early: 1, late: 1, wrong: 1, missed: 1, extra: 1, meanOffset: practice.stats.meanOffset });
  assert.ok(Math.abs(practice.stats.meanOffset) < 0.02);
});

test('fast notes each find their target', () => {
  // Eighth notes at 150 bpm.
  const names = ['E3', 'G3', 'A3', 'B3', 'A3', 'G3', 'E3', 'G3', 'A3', 'B3', 'D4', 'B3'];
  const step = 0.2;
  const { summary } = perform(melody(names, step), signalOf(names.map((name, index) => note(name, 0.5 + index * step, step))));
  assert.deepEqual(summary, [...names.map((_, index) => `${index} onTime`), 'finished']);
});

test('strummed chords in time, with one wrong chord', () => {
  const shapes = ['022000', '022000', 'x32010', '320003', 'xx0232', '022000'];
  const played = ['022000', '022000', 'x32010', '320003', 'xx0231', '022000']; // D minor instead of D
  const step = 0.6;
  const targets: PracticeTarget[] = shapes.map((shape, index) => ({ notes: board.notesFromShape(shape), time: 0.5 + index * step }));
  const { summary, events } = perform(targets, playStrings(board, played.map((shape, index) => ({ shape, at: 0.5 + index * step }))));
  assert.deepEqual(summary.map((line) => line.split(' ').slice(0, 2).join(' ')), ['0 onTime', '1 onTime', '2 onTime', '3 onTime', '4 wrong', '5 onTime', 'finished']);
  const wrong = events.find((event) => event.type === 'wrong');
  assert.ok(wrong?.type === 'wrong');
  assert.deepEqual(wrong.missing.map((midi) => noteName(midi)), ['F#4']);
});

test('at half speed the windows stay as wide for the player', () => {
  // The piece is written in quarter notes at 0.5 s; played at half speed they come every second.
  const names = ['E2', 'G2', 'A2', 'B2'];
  const targets = melody(names, 0.5, 0.25);
  const real = (index: number) => (0.25 + index * 0.5) / 0.5;
  const { summary, events } = perform(targets, signalOf([note('E2', real(0)), note('G2', real(1) + 0.15), note('A2', real(2) - 0.05), note('B2', real(3))]), 0.5);
  assert.deepEqual(summary, ['0 onTime', '1 late', '2 onTime', '3 onTime', 'finished']);
  const late = events.find((event) => event.type === 'hit' && event.index === 1);
  assert.ok(late?.type === 'hit' && Math.abs(late.offset - 0.15) < 0.03, 'the offset is in the player\'s seconds');
});

test('legato notes, rests and seeking', () => {
  const hammer = note('E4', 1.0, 0.5);
  for (let i = 0; i < Math.round(0.006 * sampleRate); i++) hammer.samples[i] = 0;
  const targets: PracticeTarget[] = [
    { notes: [parseNote('D4')], time: 0.5 },
    { notes: [parseNote('E4')], time: 1.0, legato: true },
    { notes: [], time: 1.5 },
    { notes: [parseNote('G3')], time: 2.0 },
  ];
  const signal = signalOf([note('D4', 0.5, 0.5), hammer, note('G3', 2.0)]);
  const { summary, practice } = perform(targets, signal);
  assert.deepEqual(summary, ['0 onTime', '1 onTime', '3 onTime', 'finished']);
  assert.deepEqual(practice.results, ['onTime', 'onTime', null, 'onTime']);
  practice.seek(1.9);
  assert.deepEqual(practice.results, ['onTime', 'onTime', null, null]);
  practice.reset();
  assert.deepEqual(practice.results, [null, null, null, null]);
  assert.throws(() => new TempoModePractice(new GuitarAnalyzer({ sampleRate }), [{ notes: [40] }]));
});

test('ending the run closes what is open', () => {
  const targets = melody(['E2', 'G2', 'A2'], 0.5);
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const practice = new TempoModePractice(analyzer, targets);
  // Only the first note is played, and the run ends before the others are due.
  const signal = signalOf([note('E2', 0.5)], 0.1);
  const events: TempoEvent[] = [];
  for (let i = 0; i < signal.length; i += 128) for (const frame of analyzer.push(signal.subarray(i, i + 128))) events.push(...practice.process(frame, frame.time));
  events.push(...practice.end());
  assert.deepEqual(events.map((event) => event.type), ['hit', 'missed', 'missed', 'finished']);
  assert.deepEqual(practice.results, ['onTime', 'missed', 'missed']);
  assert.deepEqual(practice.end(), [], 'ending twice adds nothing');
});

test('recorded accompaniment lets the pick replace early fret noise', () => {
  const targets = melody(['E3','G3'], .5);
  const noise = [note('E3', .5, .2), note('F3', .78, .14)];
  const run = (parts: Part[]) => perform(targets, signalOf(parts), 1, true).summary;
  assert.deepEqual(run([...noise, note('G3', 1)]), ['0 onTime','1 onTime','finished']);
  assert.deepEqual(run(noise), ['0 onTime','1 wrong F3','finished']);
  assert.deepEqual(run([note('E3', .5, .2), note('G3', .8)]), ['0 onTime','1 early','finished']);
});

test('chord symbols accept omitted doublings and rhythm strokes but require the third', () => {
  const part = (shape:string, at:number) => ({
    samples: strum(board.notesFromShape(shape), {sampleRate, at:0, duration:.36}), at
  });
  const targets:PracticeTarget[] = [
    {time:.5, duration:1.5, notes:board.notesFromShape('022000'), strum:'symbol'},
    {time:2, duration:1.5, notes:board.notesFromShape('022000'), strum:'symbol'}
  ];
  const good = perform(targets, signalOf([part('0220xx',.5),part('0220xx',1.2),part('0220xx',2.32)]));
  assert.deepEqual(good.summary,['0 onTime','1 late','finished']);
  const bad = perform(targets, signalOf([part('022100',.5),part('022xxx',2)]));
  assert.equal(bad.practice.stats.wrong,2);
  assert.equal(perform(targets,signalOf([part('0220xx',.5)],2)).practice.stats.missed,1);
});
