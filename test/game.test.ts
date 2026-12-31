import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fretboard, GuitarAnalyzer, noteName, parseNote, type Frame, type MatchResult } from '../src/engine/index.ts';
import { between } from './helpers.ts';
import { mix, pluck, strum } from './synth.ts';

const sampleRate = 48000;

/** Feeds a signal and evaluates `probe` after every frame, as a game loop would. */
function play<T>(analyzer: GuitarAnalyzer, signal: Float32Array, probe: (frame: Frame) => T): Array<{ frame: Frame; value: T }> {
  const results: Array<{ frame: Frame; value: T }> = [];
  for (let i = 0; i < signal.length; i += 128) {
    for (const frame of analyzer.push(signal.subarray(i, i + 128))) results.push({ frame, value: probe(frame) });
  }
  return results;
}

function steady<T>(results: Array<{ frame: Frame; value: T }>, from = 0.25, to = 0.6): T[] {
  return results.filter(({ frame }) => frame.time >= from && frame.time <= to).map(({ value }) => value);
}

function fadeOut(signal: Float32Array, seconds = 0.03): Float32Array {
  const length = Math.round(seconds * sampleRate);
  for (let i = 0; i < length; i++) signal[signal.length - 1 - i] *= i / length;
  return signal;
}

test('an expected chord is confirmed quickly and a wrong one is not', () => {
  const board = new Fretboard();
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const expected = board.notesFromShape('022100');

  const right = play(analyzer, strum(expected, { sampleRate, duration: 0.7 }), () => analyzer.match(expected));
  assert.ok(steady(right).every((result) => result.hit && result.coverage === 1));
  const first = right.find(({ value }) => value.hit);
  assert.ok(first && first.frame.time - 0.05 < 0.12, `E confirmed after ${first ? Math.round((first.frame.time - 0.05) * 1000) : '?'} ms`);
  assert.ok(right.filter(({ frame }) => frame.time < 0.05).every(({ value }) => !value.hit));

  // E minor instead of E major: only the third is wrong.
  analyzer.reset();
  const wrong = play(analyzer, strum(board.notesFromShape('022000'), { sampleRate, duration: 0.7 }), () => ({
    exact: analyzer.match(expected),
    lenient: analyzer.match(expected, { minCoverage: 0.8 }),
  }));
  for (const { exact, lenient } of steady(wrong)) {
    assert.equal(exact.hit, false);
    assert.deepEqual(exact.notes.filter((note) => !note.present).map((note) => noteName(note.midi)), ['G#3']);
    assert.equal(exact.coverage, 5 / 6);
    // A lenient game can still accept five strings out of six.
    assert.equal(lenient.hit, true);
  }
});

test('single expected notes', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  const playNote = (note: string, probe: () => MatchResult) => {
    analyzer.reset();
    return steady(play(analyzer, mix([{ samples: pluck(parseNote(note), { sampleRate, duration: 0.6 }), at: 0.05 }], { sampleRate }), probe));
  };
  assert.ok(playNote('A2', () => analyzer.match(['A2'])).every((result) => result.hit));
  assert.ok(playNote('A#2', () => analyzer.match(['A2'])).every((result) => !result.hit));
  assert.ok(playNote('G#2', () => analyzer.match(['A2'])).every((result) => !result.hit));
  assert.ok(playNote('A3', () => analyzer.match(['A2'])).every((result) => !result.hit));
  assert.ok(playNote('E3', () => analyzer.match(['A2'])).every((result) => !result.hit));
  assert.ok(playNote('E4', () => analyzer.match([parseNote('E4')])).every((result) => result.hit));

  // An octave too low contains every partial of the expected note: only strict matching objects.
  assert.ok(playNote('E2', () => analyzer.match(['E3'])).every((result) => result.hit));
  const strict = playNote('E2', () => analyzer.match(['E3'], { strict: true }));
  assert.ok(strict.every((result) => !result.hit && result.extra.some((note) => noteName(note.midi) === 'E2')));
  assert.ok(playNote('E3', () => analyzer.match(['E3'], { strict: true })).every((result) => result.hit));
});

test('chords are confirmed in any voicing, also with a capo', () => {
  const board = new Fretboard();
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const strumShape = (shape: string, probe: () => MatchResult, on = analyzer, fretboard = board) => {
    on.reset();
    return steady(play(on, strum(fretboard.notesFromShape(shape), { sampleRate, duration: 0.7 }), probe));
  };
  for (const shape of ['x02210', '577555', 'xx7555']) {
    assert.ok(strumShape(shape, () => analyzer.matchChord('Am')).every((result) => result.hit), `Am as ${shape}`);
    assert.ok(strumShape(shape, () => analyzer.matchChord('A')).every((result) => !result.hit), `${shape} is not A`);
    assert.ok(strumShape(shape, () => analyzer.matchChord('C')).every((result) => !result.hit), `${shape} is not C`);
  }
  assert.ok(strumShape('x32010', () => analyzer.matchChord('C', { strict: true })).every((result) => result.hit));
  assert.ok(strumShape('x32310', () => analyzer.matchChord('C', { strict: true })).every((result) => !result.hit), 'C7 is not a clean C');

  const capoBoard = new Fretboard({ capo: 2 });
  const capo = new GuitarAnalyzer({ sampleRate, fretboard: capoBoard });
  const shape = capoBoard.notesFromShape('x32010');
  assert.ok(strumShape('x32010', () => capo.match(shape), capo, capoBoard).every((result) => result.hit));
  assert.ok(strumShape('x32010', () => capo.matchChord('D'), capo, capoBoard).every((result) => result.hit));
  assert.ok(strumShape('x32010', () => capo.match(board.notesFromShape('x32010')), capo, capoBoard).every((result) => !result.hit));
});

test('nothing matches in silence', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  const results = play(analyzer, mix([], { sampleRate, duration: 0.5, noiseDb: -65 }), () => [analyzer.match(['E2', 'B2', 'E3']), analyzer.matchChord('Em')]);
  assert.ok(results.every(({ value }) => value.every((result) => !result.hit && result.coverage === 0)));
});

test('a melody becomes note events with tight onsets', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  const melody: Array<[note: string, at: number]> = [['E2', 0.1], ['G2', 0.45], ['G2', 0.8], ['B3', 1.15], ['E4', 1.5]];
  const signal = mix([...melody.map(([note, at]) => ({ samples: fadeOut(pluck(parseNote(note), { sampleRate, duration: 0.35 })), at })), { samples: new Float32Array(sampleRate * 0.4), at: 1.85 }], { sampleRate });
  const frames = play(analyzer, signal, () => null).map(({ frame }) => frame);

  const started = frames.filter((frame) => frame.noteStarted).map((frame) => frame.noteStarted!);
  assert.deepEqual(started.map((note) => note.name), melody.map(([note]) => note));
  started.forEach((note, index) => {
    const delay = note.startTime - melody[index][1];
    assert.ok(delay > 0 && delay < 0.09, `${note.name} reported ${Math.round(delay * 1000)} ms after it was plucked`);
  });
  const ended = frames.filter((frame) => frame.noteEnded).map((frame) => frame.noteEnded!.name);
  assert.deepEqual(ended, melody.map(([note]) => note));
  assert.equal(frames[frames.length - 1].activeNote, null);

  const onsets = frames.filter((frame) => frame.onset).map((frame) => frame.time);
  assert.equal(onsets.length, melody.length, `onsets at ${onsets.map((time) => time.toFixed(3))}`);
  onsets.forEach((time, index) => {
    const delay = time - melody[index][1];
    assert.ok(delay >= 0 && delay < 0.03, `onset ${index} is ${Math.round(delay * 1000)} ms late`);
  });
  // While one note sounds, nothing else is reported.
  assert.ok(between(frames, 0.25, 0.4).every((frame) => frame.activeNote?.name === 'E2' && !frame.polyphonic && frame.activeChord === null));
});

test('chord changes become chord events', () => {
  const board = new Fretboard();
  const analyzer = new GuitarAnalyzer({ sampleRate, fretboard: board });
  const changes: Array<[symbol: string, shape: string, at: number]> = [['Em', '022000', 0.1], ['C', 'x32010', 0.7], ['G', '320003', 1.3], ['D', 'xx0232', 1.9]];
  const signal = mix(changes.map(([, shape, at]) => ({ samples: fadeOut(strum(board.notesFromShape(shape), { sampleRate, duration: 0.6, at: 0 })), at })), { sampleRate });
  const frames = play(analyzer, signal, () => null).map(({ frame }) => frame);
  const events = frames.filter((frame) => frame.chordChanged && frame.activeChord).map((frame) => ({ symbol: frame.activeChord!.symbol, time: frame.time }));
  assert.deepEqual(events.map((event) => event.symbol), changes.map(([symbol]) => symbol));
  events.forEach((event, index) => {
    const delay = event.time - changes[index][2];
    assert.ok(delay < 0.2, `${event.symbol} reported after ${Math.round(delay * 1000)} ms`);
  });
});

test('tuning and capo can change while running', () => {
  const analyzer = new GuitarAnalyzer({ sampleRate });
  analyzer.setTuning('dropD');
  analyzer.setCapo(2);
  assert.equal(analyzer.fretboard.tuningName, 'dropD');
  assert.equal(analyzer.fretboard.uniformCapo, 2);
  const board = analyzer.fretboard;
  const frames = play(analyzer, strum(board.notesFromShape('000xxx'), { sampleRate, duration: 0.6 }), () => null).map(({ frame }) => frame);
  const chord = between(frames, 0.3, 0.6).map((frame) => frame.activeChord);
  assert.ok(chord.every((value) => value?.symbol === 'E5' && value.shape === 'D5'));
  analyzer.setTuning('bass');
  assert.equal(analyzer.windowSize, 8192);
  assert.equal(analyzer.fretboard.strings, 4);
});
