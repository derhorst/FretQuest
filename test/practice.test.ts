import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fretboard, GuitarAnalyzer, WaitModePractice, noteName, parseNote, type PracticeEvent, type PracticeTarget } from '../src/engine/index.ts';
import { mix, pluck, strum } from './synth.ts';

const sampleRate = 48000;
const board = new Fretboard();

type Part = { samples: Float32Array; at: number };

/** A note that stops after `duration` seconds, as when the string is fretted anew. */
function note(name: string, at: number, duration = 0.5, options: Parameters<typeof pluck>[1] = {}): Part {
  const samples = pluck(parseNote(name), { sampleRate, duration, ...options });
  const fade = Math.round(0.01 * sampleRate);
  for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
  return { samples, at };
}

function chord(shape: string, at: number, duration = 0.7): Part {
  const samples = strum(board.notesFromShape(shape), { sampleRate, duration, at: 0 });
  const fade = Math.round(0.01 * sampleRate);
  for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
  return { samples, at };
}

function targets(...steps: Array<string | string[]>): PracticeTarget[] {
  return steps.map((step) => ({ notes: (Array.isArray(step) ? step : [step]).map(parseNote) }));
}

function perform(list: PracticeTarget[], parts: Part[], tail = 0.4) {
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const practice = new WaitModePractice(analyzer, list);
  const end = Math.max(...parts.map((part) => part.at + part.samples.length / sampleRate)) + tail;
  const signal = mix(parts, { sampleRate, duration: end });
  const events: PracticeEvent[] = [];
  for (let i = 0; i < signal.length; i += 128) {
    for (const frame of analyzer.push(signal.subarray(i, i + 128))) events.push(...practice.process(frame));
  }
  const summary = events.map((event) =>
    event.type === 'hit' ? `hit ${event.index}` : event.type === 'miss' ? `miss ${event.index} heard ${event.heard.map((midi) => noteName(midi)).join('+') || '?'}` : 'finished',
  );
  return { practice, events, summary };
}

test('a melody played right advances note by note', () => {
  const { summary, events, practice } = perform(targets('E2', 'G2', 'G2', 'B3', 'E4'), [note('E2', 0.1), note('G2', 0.6), note('G2', 1.1), note('B3', 1.6), note('E4', 2.1)]);
  assert.deepEqual(summary, ['hit 0', 'hit 1', 'hit 2', 'hit 3', 'hit 4', 'finished']);
  const times = events.filter((event) => event.type === 'hit').map((event) => event.time);
  [0.1, 0.6, 1.1, 1.6, 2.1].forEach((at, index) => assert.ok(times[index] - at < 0.1, `note ${index} confirmed after ${Math.round((times[index] - at) * 1000)} ms`));
  assert.equal(practice.finished, true);
  assert.equal(practice.hits, 5);
  assert.equal(practice.misses, 0);
});

test('a wrong note is reported and the piece waits', () => {
  const { summary, events } = perform(targets('A2', 'C3'), [note('A#2', 0.1), note('A2', 0.7), note('C3', 1.3)]);
  assert.deepEqual(summary, ['miss 0 heard A#2', 'hit 0', 'hit 1', 'finished']);
  const hit = events.find((event) => event.type === 'hit');
  assert.equal(hit?.type === 'hit' && hit.attempts, 2);
  const miss = events[0];
  assert.ok(miss.type === 'miss' && miss.time - 0.1 < 0.25, 'the mistake is reported quickly');
});

test('one pluck does not pass a repeated note, and neither does a wrong note after it', () => {
  assert.deepEqual(perform(targets('A2', 'A2'), [note('A2', 0.1, 1.2)]).summary, ['hit 0']);
  assert.deepEqual(perform(targets('A2', 'A2'), [note('A2', 0.1, 0.5), note('A#2', 0.6, 0.5)]).summary, ['hit 0', 'miss 1 heard A#2']);
  assert.deepEqual(perform(targets('A2', 'A2'), [note('A2', 0.1, 0.5), note('A2', 0.6, 0.5)]).summary, ['hit 0', 'hit 1', 'finished']);
});

test('the wrong octave is a mistake', () => {
  assert.deepEqual(perform(targets('E3'), [note('E2', 0.1)]).summary, ['miss 0 heard E2']);
  assert.deepEqual(perform(targets('E3'), [note('E4', 0.1)]).summary, ['miss 0 heard E4']);
});

test('chords: a wrong third is named, the right chord passes', () => {
  const em = board.notesFromShape('022000');
  const { summary, events } = perform([{ notes: em }, { notes: board.notesFromShape('x32010') }], [chord('022100', 0.1), chord('022000', 1.0), chord('x32010', 1.9)]);
  assert.deepEqual(summary.map((line) => line.split(' heard')[0]), ['miss 0', 'hit 0', 'hit 1', 'finished']);
  const miss = events[0];
  assert.ok(miss.type === 'miss');
  assert.deepEqual(miss.missing.map((midi) => noteName(midi)), ['G3']);
  assert.ok(miss.heard.map((midi) => noteName(midi)).includes('G#3'));
});

test('a repeated chord needs a new strum of the right chord', () => {
  const em = board.notesFromShape('022000');
  assert.deepEqual(perform([{ notes: em }, { notes: em }], [chord('022000', 0.1, 1.5)]).summary, ['hit 0']);
  const wrong = perform([{ notes: em }, { notes: em }], [chord('022000', 0.1), chord('022100', 0.8)]).summary;
  assert.deepEqual(wrong.map((line) => line.split(' heard')[0]), ['hit 0', 'miss 1']);
});

test('notes may ring on while the next one is played', () => {
  const { summary } = perform(targets('E2', 'B3', 'E4'), [note('E2', 0.1, 2.0), note('B3', 0.7, 1.4), note('E4', 1.3, 0.8)]);
  assert.deepEqual(summary, ['hit 0', 'hit 1', 'hit 2', 'finished']);
});

test('legato targets need no attack', () => {
  // A hammer-on: the new pitch takes over without pick noise.
  const hammer = note('E4', 0.5, 0.6, { amplitude: 0.2 });
  const quiet = Math.round(0.006 * sampleRate);
  for (let i = 0; i < quiet; i++) hammer.samples[i] = 0;
  const list: PracticeTarget[] = [{ notes: [parseNote('D4')] }, { notes: [parseNote('E4')], legato: true }];
  assert.deepEqual(perform(list, [note('D4', 0.1, 0.4), hammer]).summary, ['hit 0', 'hit 1', 'finished']);
  // Without the hammer-on the piece stays on the legato note.
  assert.deepEqual(perform(list, [note('D4', 0.1, 0.9)]).summary, ['hit 0']);
});

test('rests are skipped, seek and reset work', () => {
  const list: PracticeTarget[] = [{ notes: [] }, ...targets('A2'), { notes: [] }, ...targets('C3'), { notes: [] }];
  const { practice, summary } = perform(list, [note('A2', 0.1), note('C3', 0.7)]);
  assert.deepEqual(summary, ['hit 1', 'hit 3', 'finished']);
  practice.seek(2);
  assert.equal(practice.index, 3);
  assert.equal(practice.finished, false);
  practice.reset();
  assert.equal(practice.index, 1);
  assert.equal(practice.hits, 0);
});
