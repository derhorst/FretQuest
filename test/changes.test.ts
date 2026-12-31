import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fretboard, GuitarAnalyzer, type Frame } from '../src/engine/index.ts';
import { run } from './helpers.ts';
import { playStrings, type Strum } from './strings.ts';

const sampleRate = 48000;
const board = new Fretboard();
const STEP = 0.7;

type Change = [name: string, shape: string, level?: number];

/** Chord names in the order they were held, with how long each lasted. */
function held(frames: Frame[]): Array<{ name: string; from: number; seconds: number }> {
  const list: Array<{ name: string; from: number; seconds: number }> = [];
  for (const frame of frames) {
    const name = frame.activeChord?.name ?? '-';
    const last = list[list.length - 1];
    if (last?.name === name) last.seconds = frame.time - last.from;
    else list.push({ name, from: frame.time, seconds: 0 });
  }
  return list;
}

const scenarios: Array<[label: string, changes: Change[]]> = [
  ['low strings of Em ring on under D', [['Em', '022000'], ['D', 'xx0232']]],
  ['G to C, the low G rings on', [['G', '320003'], ['C', 'x32010']]],
  ['C, G, D, Em', [['C', 'x32010'], ['G', '320003'], ['D', 'xx0232'], ['Em', '022000']]],
  ['Am to F on four strings', [['Am', 'x02210'], ['F', 'xx3211']]],
  ['E to A, the low E rings on', [['E', '022100'], ['A', 'x02220']]],
  ['Em to E, one finger moves', [['Em', '022000'], ['E', '022100']]],
  ['the same chord again', [['Em', '022000'], ['Em', '022000']]],
  ['a softer strum of the next chord', [['G', '320003'], ['Em', '022000', 0.8]]],
  ['D, A, Bm, G', [['D', 'xx0232'], ['A', 'x02220'], ['Bm', 'x24432'], ['G', '320003']]],
  ['power chords', [['E5', '022xxx'], ['G5', '355xxx'], ['A5', '577xxx']]],
];

test('a chord is read correctly after another chord, with strings ringing on', () => {
  const problems: string[] = [];
  for (const [label, changes] of scenarios) {
    const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
    const strums: Strum[] = changes.map(([, shape, level], index) => ({ shape, at: 0.1 + index * STEP, level }));
    const frames = run(analyzer, playStrings(board, strums));
    changes.forEach(([name], index) => {
      const at = 0.1 + index * STEP;
      const steady = frames.filter((frame) => frame.time >= at + 0.3 && frame.time <= at + STEP - 0.02);
      const share = steady.filter((frame) => frame.activeChord?.name === name).length / steady.length;
      if (share < 0.95) problems.push(`${label}: ${name} held in ${Math.round(share * 100)}% of the frames`);
      const first = frames.find((frame) => frame.time >= at && frame.activeChord?.name === name);
      if (!first || first.time - at > 0.3) problems.push(`${label}: ${name} read after ${first ? Math.round((first.time - at) * 1000) : '?'} ms`);
    });
    // Nothing else may be shown for longer than a blink while the chords change.
    const expected = new Set(changes.map(([name]) => name));
    for (const entry of held(frames)) {
      if (entry.name !== '-' && !expected.has(entry.name) && entry.seconds > 0.1) problems.push(`${label}: showed ${entry.name} for ${Math.round(entry.seconds * 1000)} ms`);
    }
  }
  assert.deepEqual(problems, []);
});

test('strings that ring on are marked and left out of the chord', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const frames = run(analyzer, playStrings(board, [{ shape: '022000', at: 0.1 }, { shape: 'xx0232', at: 0.8 }]));
  const steady = frames.filter((frame) => frame.time > 1.15 && frame.time < 1.45);
  // The open low E is still sounding under the D chord ...
  const withLowE = steady.filter((frame) => frame.notes.some((note) => note.name === 'E2'));
  assert.ok(withLowE.length > steady.length * 0.5);
  assert.ok(withLowE.every((frame) => frame.notes.find((note) => note.name === 'E2')!.ringing));
  // ... the struck strings are not marked, and the chord is D without the E.
  assert.ok(steady.every((frame) => frame.notes.filter((note) => ['D3', 'A3', 'F#4'].includes(note.name)).every((note) => !note.ringing)));
  assert.ok(steady.every((frame) => frame.activeChord?.symbol === 'D'));
  assert.ok(analyzer.matchChord('D', { strict: true }).hit, 'a strict match does not object to the ringing string');
});

test('a picked chord builds up and stays while its strings ring on', () => {
  // Am, one string after the other and back, each left ringing.
  const picks = ['x0xxxx', 'xx2xxx', 'xxx2xx', 'xxxx1x', 'xxxxx0', 'xxxx1x', 'xxx2xx', 'xx2xxx', 'x0xxxx', 'xxx2xx'];
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const frames = run(analyzer, playStrings(board, picks.map((shape, index) => ({ shape, at: 0.1 + index * 0.25 })), { tail: 0.6 }));
  // From the fourth string on the chord is complete (A, E, A, C).
  const from = 0.1 + 3 * 0.25 + 0.3;
  const later = frames.filter((frame) => frame.time >= from && frame.time <= 0.1 + picks.length * 0.25 + 0.3);
  const share = later.filter((frame) => frame.activeChord?.name === 'Am').length / later.length;
  assert.ok(share >= 0.9, `Am held in ${Math.round(share * 100)}% of the frames: ${held(later).map((entry) => `${entry.name} ${Math.round(entry.seconds * 1000)}ms`).join(', ')}`);
});
