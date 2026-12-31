import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fretboard, TUNINGS, detectChord, frequencyToMidi, identifyChord, midiToFrequency, noteName, parseChord, parseNote, transposeChord } from '../src/engine/index.ts';

test('note names and frequencies', () => {
  assert.equal(parseNote('A4'), 69);
  assert.equal(parseNote('E2'), 40);
  assert.equal(parseNote('Bb2'), 46);
  assert.equal(parseNote('F#3'), 54);
  assert.equal(parseNote('C-1'), 0);
  assert.throws(() => parseNote('H2'));
  assert.equal(noteName(40), 'E2');
  assert.equal(noteName(46, { flats: true }), 'Bb2');
  assert.equal(noteName(61, { octave: false }), 'C#');
  assert.ok(Math.abs(midiToFrequency(40) - 82.407) < 0.001);
  assert.ok(Math.abs(midiToFrequency(69, 432) - 432) < 1e-9);
  assert.ok(Math.abs(frequencyToMidi(82.407) - 40) < 0.001);
});

test('every preset tuning parses', () => {
  for (const name of Object.keys(TUNINGS) as Array<keyof typeof TUNINGS>) {
    const board = new Fretboard({ tuning: name });
    assert.equal(board.strings, TUNINGS[name].length);
    assert.equal(board.tuningName, name);
  }
});

test('fretboard positions in standard tuning', () => {
  const board = new Fretboard();
  assert.deepEqual(board.openNotes().map((midi) => noteName(midi)), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.equal(noteName(board.midiAt(0, 3)), 'G2');
  assert.deepEqual(board.positionsFor(parseNote('E4')), [
    { string: 1, fret: 19 },
    { string: 2, fret: 14 },
    { string: 3, fret: 9 },
    { string: 4, fret: 5 },
    { string: 5, fret: 0 },
  ]);
  assert.deepEqual(board.positionsFor(parseNote('D2')), []);
  assert.equal(noteName(board.lowestNote), 'E2');
  assert.equal(noteName(board.highestNote), 'D6');
  assert.deepEqual(board.notesFromShape('x32010').map((midi) => noteName(midi)), ['C3', 'E3', 'G3', 'C4', 'E4']);
  assert.deepEqual(board.notesFromShape('x-10-12-12-11-x').map((midi) => noteName(midi)), ['G3', 'D4', 'G4', 'A#4']);
  assert.deepEqual(board.notesFromShape([null, 3, 2, 0, 1, 0]), board.notesFromShape('x32010'));
  assert.throws(() => board.notesFromShape('x3201'));
  assert.throws(() => board.midiAt(6, 0));
  assert.throws(() => board.midiAt(0, 23));
});

test('a capo shifts tablature frets, not the tuning', () => {
  const board = new Fretboard({ capo: 2 });
  assert.deepEqual(board.openNotes().map((midi) => noteName(midi)), ['F#2', 'B2', 'E3', 'A3', 'C#4', 'F#4']);
  assert.equal(noteName(board.midiAt(0, 3)), 'A2');
  assert.deepEqual(board.positionsFor(parseNote('E2')), []);
  assert.deepEqual(board.positionsFor(parseNote('F#2')), [{ string: 0, fret: 0 }]);
  assert.equal(noteName(board.lowestNote), 'F#2');
  assert.equal(noteName(board.highestNote), 'D6');
  assert.throws(() => board.midiAt(0, 21));
  assert.equal(board.playableNotes()[0], parseNote('F#2'));
  assert.equal(identifyChord(board.notesFromShape('320003'))?.name, 'A');
  assert.equal(board.withCapo(0).uniformCapo, 0);
});

test('alternate tunings, custom tunings and partial capos', () => {
  assert.equal(noteName(new Fretboard({ tuning: 'dropD' }).lowestNote), 'D2');
  assert.equal(identifyChord(new Fretboard({ tuning: 'openG' }).notesFromShape('000000'))?.symbol, 'G/D');
  assert.equal(identifyChord(new Fretboard({ tuning: 'dadgad' }).notesFromShape('000000'))?.name, 'Dsus4');
  const custom = new Fretboard({ tuning: ['C2', 'G2', 'D3', 'G3', 'B3', 'D4'], frets: 24 });
  assert.equal(custom.tuningName, null);
  assert.equal(noteName(custom.highestNote), 'D6');
  const partial = new Fretboard({ capo: [0, 2, 2, 2, 0, 0] });
  assert.equal(partial.uniformCapo, null);
  assert.deepEqual(partial.openNotes().map((midi) => noteName(midi)), ['E2', 'B2', 'E3', 'A3', 'B3', 'E4']);
  assert.equal(new Fretboard({ capo: 3 }).withTuning('dropD').uniformCapo, 3);
  assert.equal(new Fretboard().withTuning('bass').strings, 4);
  assert.throws(() => new Fretboard({ tuning: 'nope' as 'standard' }));
  assert.throws(() => new Fretboard({ capo: [1, 2] }));
});

test('chords are named from their notes', () => {
  const board = new Fretboard();
  const cases: Array<[shape: string, symbol: string]> = [
    ['022100', 'E'],
    ['022000', 'Em'],
    ['x02220', 'A'],
    ['x02210', 'Am'],
    ['x32010', 'C'],
    ['320003', 'G'],
    ['xx0232', 'D'],
    ['xx0231', 'Dm'],
    ['133211', 'F'],
    ['x24432', 'Bm'],
    ['022xxx', 'E5'],
    ['x02020', 'A7'],
    ['x32000', 'Cmaj7'],
    ['x02010', 'Am7'],
    ['xx0233', 'Dsus4'],
    ['x02200', 'Asus2'],
    ['x32310', 'C7'],
    ['xx0212', 'D7'],
    ['x3201x', 'C'],
    ['032010', 'C/E'],
    ['xx0101', 'Ddim7'],
    ['x03221', 'Aaug'],
    ['x32030', 'Cadd9'],
  ];
  for (const [shape, symbol] of cases) assert.equal(identifyChord(board.notesFromShape(shape))?.symbol, symbol, shape);
  assert.equal(identifyChord([parseNote('E2')]), null);
});

test('the bass note settles chords that share their notes', () => {
  const chroma = new Float64Array(12);
  for (const pc of [9, 0, 4, 7]) chroma[pc] = 1;
  assert.equal(detectChord(chroma, { bass: parseNote('A2') })?.name, 'Am7');
  assert.equal(detectChord(chroma, { bass: parseNote('C3') })?.name, 'C6');
  assert.equal(detectChord(chroma, { bass: parseNote('C3'), qualities: ['', 'm', 'm7'] })?.symbol, 'Am7/C');
  assert.equal(detectChord(new Float64Array(12)), null);
});

test('chord symbols parse and transpose', () => {
  assert.deepEqual(parseChord('Am7').pitchClasses, [9, 0, 4, 7]);
  assert.equal(parseChord('Bbmaj7').root, 10);
  assert.equal(parseChord('F#m').name, 'F#m');
  assert.equal(parseChord('C/E').bass, 4);
  assert.equal(parseChord('Cmin').name, 'Cm');
  assert.equal(parseChord('Db').name, 'C#');
  assert.equal(parseChord('Db', 'flats').name, 'Db');
  assert.throws(() => parseChord('Xyz'));
  assert.throws(() => parseChord('Cfoo'));
  assert.equal(transposeChord(parseChord('A'), -2).name, 'G');
  assert.equal(transposeChord(parseChord('C/E'), 2).symbol, 'D/F#');
});
