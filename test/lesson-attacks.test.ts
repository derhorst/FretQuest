import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fretboard, GuitarAnalyzer, TempoModePractice, WaitModePractice, type PracticeEvent, type PracticeTarget, type TempoEvent, type WaitModeOptions} from '../src/engine/index.ts';
import {shapes, strictMatcher} from '../src/drills/chord-drill.ts';
import {recognitionOptions} from '../src/audio/recognition.ts';
import {studies} from '../src/course/course-studies.ts';
import {courseTarget} from '../src/course/course-target.ts';
import {course} from '../src/course/course.ts';
import {mix, pluck, random} from './synth.ts';
import {playStrings} from './strings.ts';

const board = new Fretboard();
const em = board.notesFromShape('022000');

// Keep the vibration of the lower fret as the finger lifts, but leave out
// the pick transient until the string is actually struck again.
type FingerStep=[fret:number,at:number,level?:number,lift?:boolean];
function descending(steps:FingerStep[],sampleRate:number,legato=false){
  const targets=course.find(l=>l.id==='solo1')!.steps.slice(3).map((step,i)=>({
    ...courseTarget(step,board),legato:legato&&i===2
  }));
  const parts=steps.map(([fret,at,level=1,lift=false],i)=>{
    const duration=(steps[i+1]?.[1]??at+.4)-at;
    const skip=lift ? .15 : 0;
    const samples=pluck(64+fret,{sampleRate,duration:duration+skip,amplitude:.12*level,seed:456+i*68})
      .slice(Math.round(sampleRate*skip));
    const fade=Math.round(.004*sampleRate);
    for(let j=0;j<fade;j++){
      samples[samples.length-1-j]*=j/fade;
      if(lift)samples[j]*=j/fade;
    }
    return {samples,at};
  });
  const input=new GuitarAnalyzer({sampleRate});
  const judge=new WaitModePractice(input,targets,recognitionOptions('relaxed'));
  const events:PracticeEvent[]=[];
  const audio=mix(parts,{sampleRate});
  for(let i=0;i<audio.length;i+=128){
    for(const frame of input.push(audio.subarray(i,i+128)))events.push(...judge.process(frame));
  }
  return events.filter(e=>e.type!=='finished');
}

test('a finger lift on the high e neither advances to fret 2 nor penalizes the real pick',()=>{
  for(const sampleRate of [44100,48000]){
    const picked:FingerStep[]=[[4,.1],[3,.5]];
    for(const fret of [2,0]){
      const release:FingerStep=[fret,.64,.34,true];
      const events=descending([...picked,release,[2,1],[1,1.35]],sampleRate);
      assert.deepEqual(events.map(e=>e.type),['hit','hit','hit','hit']);
      assert.ok(events[2].time>=1&&events[2].time<1.15);
      assert.ok(events[2].type==='hit'&&events[2].attempts===1);
    }
    const earlier=descending([[4,.1],[3,.5,.3,true],[3,.64],[2,1]],sampleRate);
    assert.deepEqual(earlier.map(e=>e.type),['hit','hit','hit']);
    assert.ok(earlier[1].time>=.64);
  }
});

test('fast and light picks, a wrong fret and explicit pull-offs remain distinct',()=>{
  for(const rate of [44100,48000]){
    const quick=descending([[4,.1],[3,.24],[2,.38],[1,.52]],rate);
    assert.deepEqual(quick.map(e=>e.type),['hit','hit','hit','hit']);
    const soft=descending([[4,.1],[3,.5,.3],[2,.72,.16]],rate);
    assert.deepEqual(soft.map(e=>e.type),['hit','hit','hit']);
    const wrong=descending([[4,.1],[3,.5],[1,.78]],rate);
    assert.deepEqual(wrong.map(e=>e.type),['hit','hit','miss']);
    const pull=descending([[4,.1],[3,.5],[2,.64,.34,true]],rate,true);
    assert.deepEqual(pull.map(e=>e.type),['hit','hit','hit']);
  }
});

function waitEvents(audio: Float32Array, sequence: number[][], sampleRate: number, options?: WaitModeOptions) {
  const input = new GuitarAnalyzer({sampleRate});
  const judge = new WaitModePractice(strictMatcher(input), sequence.map(notes => ({notes})), options);
  const events: PracticeEvent[] = [];
  for (let i = 0; i < audio.length; i += 128) {
    for (const frame of input.push(audio.subarray(i, i + 128))) {
      events.push(...judge.process(frame));
    }
  }
  return events;
}

function play(audio: Float32Array, sequence: number[][], sampleRate = 48000) {
  const events = waitEvents(audio, sequence, sampleRate);
  return {
    hits: events.filter(e => e.type === 'hit').map(e => e.index),
    misses: events.filter(e => e.type === 'miss').map(e => e.heard)
  };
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

test('lifting fingers during a chord change does not count as a strum or cost an attempt', () => {
  const shape = (name: string) => shapes.get(name)![0];
  for (const [from, to, release, delay, spread = .008] of [
    ['Dm', 'Am', 'xxx0xx', .85], // G string rings as the finger lifts
    ['Dm', 'Am', 'xxxx00', .85],
    ['Dm', 'Am', 'xxx000', .85, .04],
    ['Am', 'Dm', 'xxxx0x', .85],
    ['D', 'Dm', 'xxxxx0', .12], // the downstroke follows before the contact settles
    ['E', 'Em', 'xxx0xx', .85]
  ] as const) {
    const targets = [from, to].map(name => board.notesFromShape(shape(name)));
    const audio = playStrings(board, [
      {at: .1, shape: shape(from)},
      {at: .69, shape: release, level: .25},
      {at: .69 + delay, shape: shape(to)}
    ], {spread});
    const events = waitEvents(audio, targets, 48000, recognitionOptions('relaxed'));
    assert.deepEqual(events.map(e => e.type), ['hit', 'hit', 'finished'], from + ' → ' + to + ' via ' + release);
    assert.ok(events[1].time >= .69 + delay);
    assert.ok(events[1].type === 'hit' && events[1].attempts === 1);
  }
});

test('strumming A major or repeating Dm instead of Am is still a mistake', () => {
  for (const [shape, level] of [['x02220', 1], ['x02220', .35], ['xx0231', .65]] as const) {
    const audio = playStrings(board, [{at: .1, shape: 'xx0231'}, {at: .69, shape, level}]);
    const targets = ['xx0231', 'x02210'].map(shape => board.notesFromShape(shape));
    const events = waitEvents(audio, targets, 48000, recognitionOptions('relaxed'));
    assert.deepEqual(events.map(e => e.type), ['hit', 'miss']);
  }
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

function playInTime(audio: Float32Array, target: PracticeTarget, {speed = 1, allowChangeNoise = false} = {}) {
  const input = new GuitarAnalyzer({sampleRate: 48000});
  const targets = [{time: .1, notes: em}, target].map(t => ({...t, time: t.time! * speed}));
  const judge = new TempoModePractice(input, targets, {allowChangeNoise});
  const events: TempoEvent[] = [];
  for (let i = 0; i < audio.length; i += 128) {
    for (const frame of input.push(audio.subarray(i, i + 128))) {
      events.push(...judge.process(frame, frame.time * speed, speed));
    }
  }
  events.push(...judge.end(speed));
  return {events, results: judge.results, stats: judge.stats};
}

test('a mute leaves the beat open for the real pick, with its own offset and pitch', () => {
  const ringing = dampedChord(em.map(() => 1), 1, {contact: .8, thump: .15, pitch: 40, seed: 1});
  const target = {time: .94, notes: [40]};
  for (const pitch of [40, 45]) {
    const audio = mix([{samples: ringing}, {at: .97, samples: pluck(pitch, {amplitude: .12, duration: .45})}]);
    for (const allowChangeNoise of [false, true]) {
      const {events, stats} = playInTime(audio, target, {allowChangeNoise, speed: allowChangeNoise ? .5 : 1});
      const second = events[1];
      assert.ok(second.type === 'hit' || second.type === 'wrong');
      assert.equal(second.type, pitch === 40 ? 'hit' : 'wrong');
      assert.ok(Math.abs(second.offset - .03) < .02);
      assert.equal(stats.extra, 0);
    }
  }
  // Neither timeout nor stopping during verification may award points or
  // leave the provisional target unaccounted for.
  for (const audio of [ringing, ringing.slice(0, .96 * 48000)]) {
    const {events} = playInTime(audio, {time: .62, notes: [40]});
    assert.deepEqual(events.map(e => e.type), ['hit', 'missed', 'finished']);
  }
});

test('ringing strings do not cost extra strokes between beats or substitute for repeated strums', () => {
  const swell = dampedChord(em.map(() => 1.45), 1, {contact: .8});
  const muted = dampedChord([0, 0, 0, 1, 1, 1], 1, {contact: .8});
  for (const audio of [swell, muted]) {
    const {stats} = playInTime(audio, {time: 1.4, notes: em});
    assert.equal(stats.extra, 0);
    for (const strum of [undefined, 'symbol', 'tab'] as const) {
      assert.deepEqual(playInTime(audio, {time: .8, notes: em, strum}).results, ['onTime', 'missed']);
    }
  }
  const pick = playStrings(board, [{at: .1, shape: '022000'}, {at: .8, shape: 'x0xxxx'}]);
  assert.equal(playInTime(pick, {time: 1.4, notes: em}).stats.extra, 1);
});

test('an old Em chord name cannot hide a new E major strum in a tab or chord sheet', () => {
  const wrong = playStrings(board, [{at: .1, shape: '022000'}, {at: .65, shape: '022100'}]);
  const soft = playStrings(board, [{at: .1, shape: '022000'}, {at: .65, shape: '022000', level: .5}]);
  for (const strum of ['symbol', 'tab'] as const) {
    const target = {time: .65, notes: em, strum};
    assert.deepEqual(playInTime(wrong, target).results, ['onTime', 'wrong']);
    assert.deepEqual(playInTime(soft, target).results, ['onTime', 'onTime']);
  }
});

test('a soft pick on a middle string is heard in both drills and songs', () => {
  for (const shape of ['xx2xxx', 'xxx0xx', 'xxxx0x']) {
    const audio = playStrings(board, [{at: .1, shape: '022000'}, {at: .8, shape, level: .5}]);
    const notes = board.notesFromShape(shape);
    assert.deepEqual(play(audio, [em, notes]), {hits: [0, 1], misses: []});
    assert.deepEqual(playInTime(audio, {time: .8, notes}).results, ['onTime', 'onTime']);
  }
});
