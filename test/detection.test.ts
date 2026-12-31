import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fretboard, GuitarAnalyzer, noteName, parseNote, type Frame, type TuningName } from '../src/engine/index.ts';
import { between, mode, run } from './helpers.ts';
import { mix, pluck, strum } from './synth.ts';

const sampleRate = 48000;

/** Plays one note and returns the frames of its sustained part. */
function sustain(analyzer: GuitarAnalyzer, midi: number, options: Parameters<typeof pluck>[1] = {}) {
  analyzer.reset();
  const rate = options.sampleRate ?? sampleRate;
  const signal = mix([{ samples: pluck(midi, { sampleRate: rate, duration: 0.45, ...options }), at: 0.05 }], { sampleRate: rate });
  return between(run(analyzer, signal), 0.2, 0.45);
}

function assertSingleNote(analyzer: GuitarAnalyzer, midi: number, options: Parameters<typeof pluck>[1] = {}, label = '') {
  const frames = sustain(analyzer, midi, options);
  const [pitch, pitchShare] = mode(frames.map((frame) => frame.pitch?.midi));
  assert.equal(pitch, midi, `${label} pitch of ${noteName(midi)}: got ${pitch === undefined ? 'nothing' : noteName(pitch)}`);
  assert.ok(pitchShare >= 0.9, `${label} pitch of ${noteName(midi)} only in ${Math.round(pitchShare * 100)}% of the frames`);
  const [notes, notesShare] = mode(frames.map((frame) => frame.notes.map((note) => note.name).join(' ')));
  assert.equal(notes, noteName(midi), `${label} notes for ${noteName(midi)}`);
  assert.ok(notesShare >= 0.9, `${label} notes for ${noteName(midi)} only in ${Math.round(notesShare * 100)}% of the frames`);
  return frames;
}

test('every note on the neck in standard tuning', () => {
  const board = new Fretboard();
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  assert.equal(analyzer.windowSize, 4096);
  for (let string = 0; string < board.strings; string++) {
    for (let fret = 0; fret <= 19; fret++) {
      const midi = board.midiAt(string, fret);
      const frames = assertSingleNote(analyzer, midi, { seed: string * 100 + fret });
      for (const frame of frames) {
        if (frame.pitch?.midi !== midi) continue;
        assert.ok(Math.abs(frame.pitch.cents) < 8, `${noteName(midi)} is ${frame.pitch.cents.toFixed(1)} cents off`);
        assert.ok(frame.pitch.positions.some((position) => position.string === string && position.fret === fret));
      }
    }
  }
});

test('low strings without a fundamental (small microphones)', () => {
  const board = new Fretboard();
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  for (const string of [0, 1, 2]) {
    for (const fret of [0, 1, 3, 5, 7]) assertSingleNote(analyzer, board.midiAt(string, fret), { fundamentalGain: 0.1 }, 'weak fundamental:');
  }
});

test('alternate tunings and capo positions', () => {
  const tunings: TuningName[] = ['dropD', 'dropC', 'halfStepDown', 'fullStepDown', 'dadgad', 'openG', 'openD', 'sevenString', 'baritone', 'bass', 'ukulele'];
  for (const tuning of tunings) {
    for (const capo of tuning === 'dropD' ? [0, 2, 5] : [0]) {
      const board = new Fretboard({ tuning, capo });
      const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
      for (let string = 0; string < board.strings; string++) {
        for (const fret of [0, 7, 12]) {
          const midi = board.midiAt(string, fret);
          const frames = assertSingleNote(analyzer, midi, {}, `${tuning} capo ${capo}:`);
          const positions = frames.find((frame) => frame.pitch)?.pitch?.positions ?? [];
          assert.ok(positions.some((position) => position.string === string && position.fret === fret), `${tuning} capo ${capo}: position of ${noteName(midi)}`);
        }
      }
    }
  }
});

test('44.1 kHz input and a 432 Hz reference pitch', () => {
  const board = new Fretboard();
  const analyzer = new GuitarAnalyzer({ sampleRate: 44100, fretboard: board });
  for (const midi of board.openNotes()) assertSingleNote(analyzer, midi, { sampleRate: 44100 }, '44.1 kHz:');
  const retuned = new GuitarAnalyzer({ sampleRate, fretboard: board, a4: 432 });
  for (const midi of board.openNotes()) {
    const frames = assertSingleNote(retuned, midi, { a4: 432 }, 'A4 = 432:');
    assert.ok(frames.every((frame) => !frame.pitch || Math.abs(frame.pitch.cents) < 8));
  }
});

test('the tuner reading follows a detuned string', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  for (const [note, detune] of [['E2', -25], ['A2', 18], ['G3', -12], ['E4', 30]] as const) {
    const frames = sustain(analyzer, parseNote(note), { detuneCents: detune, inharmonicity: 0 });
    const cents = frames.map((frame) => frame.pitch?.cents ?? NaN);
    assert.ok(cents.every((value) => Math.abs(value - detune) < 3), `${note} detuned by ${detune}: read ${cents[0]?.toFixed(1)}`);
  }
});

test('silence and noise produce nothing', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  const frames = run(analyzer, mix([], { sampleRate, duration: 1, noiseDb: -62 }));
  assert.ok(frames.length > 80);
  for (const frame of frames) {
    assert.equal(frame.silent, true);
    assert.equal(frame.pitch, null);
    assert.equal(frame.notes.length, 0);
    assert.equal(frame.chord, null);
    assert.equal(frame.onset, false);
    assert.equal(frame.activeNote, null);
  }
  // Loud noise is not silent, but it has no pitch and must not turn into notes or chords.
  const loud = run(analyzer, mix([], { sampleRate, duration: 1, noiseDb: -20 })).slice(10);
  assert.ok(loud.every((frame) => frame.pitch === null && frame.chord === null && frame.activeNote === null));
});

const chords: Array<[symbol: string, shape: string, tuning: TuningName, capo: number, shapeName: string | null]> = [
  ['E', '022100', 'standard', 0, null],
  ['Em', '022000', 'standard', 0, null],
  ['A', 'x02220', 'standard', 0, null],
  ['Am', 'x02210', 'standard', 0, null],
  ['C', 'x32010', 'standard', 0, null],
  ['G', '320003', 'standard', 0, null],
  ['D', 'xx0232', 'standard', 0, null],
  ['Dm', 'xx0231', 'standard', 0, null],
  ['F', '133211', 'standard', 0, null],
  ['Bm', 'x24432', 'standard', 0, null],
  ['E5', '022xxx', 'standard', 0, null],
  ['A5', 'x022xx', 'standard', 0, null],
  ['G5', '355xxx', 'standard', 0, null],
  ['A7', 'x02020', 'standard', 0, null],
  ['E7', '020100', 'standard', 0, null],
  ['D7', 'xx0212', 'standard', 0, null],
  ['Cmaj7', 'x32000', 'standard', 0, null],
  ['Am7', 'x02010', 'standard', 0, null],
  ['Dsus4', 'xx0233', 'standard', 0, null],
  ['Asus2', 'x02200', 'standard', 0, null],
  ['A', '320003', 'standard', 2, 'G'],
  ['F#m', '022000', 'standard', 2, 'Em'],
  ['Eb', 'x32010', 'standard', 3, 'C'],
  ['D', 'x32010', 'standard', 2, 'C'],
  ['D5', '000xxx', 'dropD', 0, null],
  ['G/D', '000000', 'openG', 0, null],
  ['C5', '000xxx', 'dropC', 0, null],
  ['Eb', '022100', 'halfStepDown', 0, null],
  ['D', '022100', 'fullStepDown', 0, null],
];

test('strummed chords are named, with the capo shape', () => {
  const problems: string[] = [];
  let strayFrames = 0;
  let steadyFrames = 0;
  for (const [symbol, shape, tuning, capo, shapeName] of chords) {
    const board = new Fretboard({ tuning, capo });
    const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
    const frames = run(analyzer, strum(board.notesFromShape(shape), { sampleRate, duration: 0.8 }));
    const label = `${symbol} (${shape}, ${tuning}, capo ${capo})`;
    const steady = between(frames, 0.3, 0.7);
    // Whether the lowest string of a dense open tuning is heard as the bass varies; the chord does not.
    const read = (frame: Frame) => (symbol.includes('/') ? frame.activeChord?.name : frame.activeChord?.symbol);
    const expected = symbol.split('/')[0];
    const [active, share] = mode(steady.map(read));
    if (active !== expected || share < 0.95) problems.push(`${label}: read as ${active} in ${Math.round(share * 100)}% of the frames`);
    if ((steady[0].activeChord?.shape ?? null) !== shapeName) problems.push(`${label}: shape ${steady[0].activeChord?.shape}`);
    // The first chord that settles is the right one, and it settles quickly.
    const first = frames.find((frame) => frame.activeChord);
    const delay = first ? Math.round((first.time - 0.05) * 1000) : NaN;
    if (!first || read(first) !== expected || !(delay <= 200)) problems.push(`${label}: first settled on ${first?.activeChord?.symbol} after ${delay} ms`);
    if (!steady.every((frame) => frame.polyphonic)) problems.push(`${label}: not polyphonic`);
    const played = new Set(board.notesFromShape(shape).map((midi) => midi % 12));
    const stray = steady.filter((frame) => frame.notes.some((note) => !played.has(note.midi % 12)));
    strayFrames += stray.length;
    steadyFrames += steady.length;
    if (stray.length > steady.length * 0.5) problems.push(`${label}: notes outside the chord in ${Math.round((stray.length / steady.length) * 100)}% of the frames`);
  }
  assert.deepEqual(problems, []);
  // Notes that do not belong to the chord are rare overall.
  assert.ok(strayFrames < steadyFrames * 0.05, `stray notes in ${((strayFrames / steadyFrames) * 100).toFixed(1)}% of all frames`);
});

test('two notes at once', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  for (const pair of [['E2', 'B2'], ['A2', 'C#3'], ['D3', 'F3'], ['G3', 'B3'], ['C4', 'E4'], ['E3', 'D4'], ['A3', 'G4'], ['E4', 'G#4'], ['B3', 'E4']]) {
    analyzer.reset();
    const frames = between(run(analyzer, strum(pair.map(parseNote), { sampleRate, duration: 0.5, spread: 0 })), 0.25, 0.5);
    const [notes, share] = mode(frames.map((frame) => frame.notes.map((note) => note.name).join(' ')));
    assert.equal(notes, pair.join(' '));
    assert.ok(share >= 0.9, `${pair.join('+')} in ${Math.round(share * 100)}% of the frames`);
  }
});
