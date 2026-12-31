import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fretboard, GuitarAnalyzer, WaitModePractice} from '../src/engine/index.ts';
import {shapes, strictMatcher} from '../src/drills/chord-drill.ts';
import {studies} from '../src/course/course-studies.ts';
import {courseTarget} from '../src/course/course-target.ts';
import {mix, pluck, random} from './synth.ts';
import {playStrings} from './strings.ts';

const board = new Fretboard();
const em = board.notesFromShape('022000');

function play(audio: Float32Array, sequence: number[][], sampleRate = 48000) {
  const input = new GuitarAnalyzer({sampleRate});
  const judge = new WaitModePractice(strictMatcher(input), sequence.map(notes => ({notes})));
  const hits: number[] = [];
  const misses: number[][] = [];
  for (let i = 0; i < audio.length; i += 128) {
    for (const frame of input.push(audio.subarray(i, i + 128))) {
      for (const event of judge.process(frame)) {
        if (event.type === 'hit') hits.push(event.index);
        if (event.type === 'miss') misses.push(event.heard);
      }
    }
  }
  return {hits, misses};
}

test('Two beats per chord follows every stroke, including softer repeats over ringing strings', () => {
  const steps = studies.find(l => l.id === 'time1')!.steps;
  const fingerings = steps.map(name => shapes.get(name)![0]);
  const targets = fingerings.map(shape => board.notesFromShape(shape));
  for (const [sampleRate, beat, level] of [[48000, .75, .5], [44100, .45, .5]]) {
    const audio = playStrings(board, fingerings.map((shape, i) => ({
      shape, at: .15 + beat * i, level: i % 2 ? level : 1
    })), {sampleRate, spread: sampleRate === 44100 ? .006 : .008});
    assert.deepEqual(play(audio, targets, sampleRate), {hits: steps.map((_, i) => i), misses: []});
  }
});

test('a fast, very light second downstroke can repeat Am', () => {
  const shape = 'x02210';
  const notes = board.notesFromShape(shape);
  const audio = playStrings(board, [{at: .15, shape}, {at: .6, shape, level: .35}]);
  assert.deepEqual(play(audio, [notes, notes]), {hits: [0, 1], misses: []});
});

test('one picked string or a major third cannot stand in for a second Em strum', () => {
  for (const shape of ['0xxxxx', 'xx2xxx', 'xxxxx0', '022100']) {
    const audio = playStrings(board, [{at: .15, shape: '022000'}, {at: .8, shape}]);
    const {hits, misses} = play(audio, [em, em]);
    assert.deepEqual(hits, [0], shape);
    if (shape === '022100') assert.equal(misses.length, 1);
  }
});

test('a real pick over Em can be right or wrong even while the target string rings', () => {
  for (const shape of ['0xxxxx', 'x0xxxx']) {
    const audio = playStrings(board, [{at: .1, shape: '022000'}, {at: .65, shape}]);
    const result = play(audio, [em, [40]]);
    assert.deepEqual(result, shape === '0xxxxx' ? {hits: [0, 1], misses: []} : {hits: [0], misses: [[45]]});
  }
});

test('Bass and brush follows the full lesson with both repeated and changing bass strings', () => {
  const steps = studies.find(l => l.id === 'time2')!.steps;
  const targets = steps.map(step => courseTarget(step, board).notes);
  for (const sampleRate of [44100, 48000]) {
    const audio = playStrings(board, steps.map((step, i) => ({
      shape: step === '60' ? '0xxxxx' : step === '50' ? 'x0xxxx' : shapes.get(step)![0],
      at: .1 + .7 * i
    })), {sampleRate});
    assert.deepEqual(play(audio, targets, sampleRate), {hits: steps.map((_, i) => i), misses: []});
  }
});

test('a soft thumb stroke can replace a louder bass in a ringing chord', () => {
  for (const [shape, bass, at] of [
    ['022000', '0xxxxx', .87], ['x02210', 'x0xxxx', .87],
    ['022000', '0xxxxx', .55], ['x02210', 'x0xxxx', .43]
  ] as const) {
    const audio = playStrings(board, [{at: .1, shape}, {at, shape: bass, level: .5}]);
    const targets = [shape, bass].map(fingering => board.notesFromShape(fingering));
    assert.deepEqual(play(audio, targets), {hits: [0, 1], misses: []});
  }
});

// The hand makes a short contact noise while some or all of a chord decays.
// Keep the analyser running through the transition to the single-string task.
function dampedChord(gains: number[], level: number, {notes = em, contact = .62, thump = 0, pitch = 43, seed = 0} = {}) {
  const sampleRate = 48000;
  const parts = notes.map((midi, k) => {
    const at = .1 + .008 * k;
    const samples = pluck(midi, {sampleRate, amplitude: .12 * level, duration: contact + .68 - at, seed: 1000 * k + midi + seed});
    for (let i = 0; i < samples.length; i++) {
      const age = i / sampleRate + at - contact;
      if (age >= 0) samples[i] *= 1 + (gains[k] - 1) * Math.min(1, age / .006);
    }
    return {at, samples};
  });
  const rand = random(730);
  const length = sampleRate * .01;
  parts.push({at: contact, samples: Float32Array.from({length}, (_, i) => (rand() * 2 - 1) * .056 * (1 - i / length))});
  if (thump) parts.push({at: contact, samples: pluck(pitch, {amplitude: thump, duration: .19, seed: 123 + seed})
    .map((x, i) => x * Math.exp(-i / (sampleRate * .035)))});
  return mix(parts, {noiseDb: -82});
}

test('a thump or a volume swell over a ringing chord scores neither a bass hit nor a miss', () => {
  for (const notes of [em, board.notesFromShape('x02210')]) {
    for (const pitch of [40, 45]) {
      const audio = dampedChord(notes.map(() => 1), 1, {notes, contact: .8, thump: .15, pitch, seed: 1});
      assert.deepEqual(play(audio, [notes, [pitch]]), {hits: [0], misses: []}, notes[0] + ' → ' + pitch);
    }
    const swell = dampedChord(notes.map(() => 1.45), 1, {notes, contact: .8});
    assert.deepEqual(play(swell, [notes, [notes[0]]]), {hits: [0], misses: []});
  }
});

test('hand noise, partial mutes and a very quiet chord tail do not score a string', () => {
  for (const audio of [
    dampedChord([1, 1, 1, 1, 1, 1], 1),
    dampedChord([1, 1, 1, 1, 1, 1], .035),
    dampedChord([0, 1, 1, 0, 0, 0], 1),
    dampedChord([0, 0, 0, 1, 1, 1], 1),
    dampedChord([0, 0, 0, 0, 0, 0], 1, {thump: .19})
  ]) {
    const input = new GuitarAnalyzer({sampleRate: 48000});
    const judges = [...em.map(midi => [midi]), em].map(notes => new WaitModePractice(strictMatcher(input), [{notes}]));
    let contacts = 0;
    for (let i = 0; i < audio.length; i += 128) {
      for (const frame of input.push(audio.subarray(i, i + 128))) {
        if (frame.time < .4) continue;
        if (frame.onset) contacts++;
        for (const judge of judges) judge.process(frame);
      }
    }
    assert.ok(contacts > 0, 'contact must actually trigger the onset detector');
    for (const judge of judges) assert.equal(judge.hits + judge.misses, 0);
  }
});
