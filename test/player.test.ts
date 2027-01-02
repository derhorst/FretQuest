import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as alphaTab from '@coderline/alphatab';
import { noteName } from '../src/engine/index.ts';
import { EXAMPLE_TEX } from '../src/notation/example.ts';
import { alignmentEvents, annotateChords, fretboardFor, listTracks, playbackTargetsFor, targetsFor } from '../src/notation/score.ts';

const TEX = `\\title "Test" \\tempo 90
\\track "Gitarre" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) \\capo 2
0.6.4 3.6.4 (0.6 2.5 2.4).4 r.4 | 5.3{h}.8 7.3.8 -.3.4 2.1.4 x.2.4 |
\\track "Bass" \\staff{tabs} \\tuning (G2 D2 A1 E1)
0.4.2 3.4.2 | r.1 |
`;

function load(tex: string): alphaTab.model.Score {
  const settings = new alphaTab.Settings();
  // Through a real Guitar Pro 7 file, so that the same path as an opened file is exercised.
  const bytes = new alphaTab.exporter.Gp7Exporter().export(alphaTab.importer.ScoreLoader.loadAlphaTex(tex, settings), settings);
  return alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, settings);
}

test('tuning and capo come from the Guitar Pro file', () => {
  const score = load(TEX);
  assert.deepEqual(listTracks(score).map((track) => [track.name, track.playable, track.strings]), [['Gitarre', true, 6], ['Bass', true, 4]]);
  const guitar = fretboardFor(score.tracks[0].staves[0]);
  assert.deepEqual(guitar.tuning.map((midi) => noteName(midi)), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.equal(guitar.uniformCapo, 2);
  assert.deepEqual(guitar.openNotes().map((midi) => noteName(midi)), ['F#2', 'B2', 'E3', 'A3', 'C#4', 'F#4']);
  const bass = fretboardFor(score.tracks[1].staves[0]);
  assert.deepEqual(bass.tuning.map((midi) => noteName(midi)), ['E1', 'A1', 'D2', 'G2']);
  assert.equal(bass.uniformCapo, 0);
});

test('beats become targets with sounding notes, positions and timing', () => {
  const score = load(TEX);
  const board = fretboardFor(score.tracks[0].staves[0]);
  const targets = targetsFor(score, 0);
  assert.deepEqual(
    targets.map((target) => target.notes.map((midi) => noteName(midi)).join('+') + (target.legato ? ' legato' : '')),
    ['F#2', 'A2', 'F#2+C#3+F#3', 'D4', 'E4 legato', 'G#4', ''],
  );
  // The sounding pitch equals what the fretboard gives for the written string and fret.
  for (const target of targets) {
    assert.deepEqual(target.notes, target.positions!.map((position) => board.midiAt(position.string, position.fret)));
  }
  assert.deepEqual(targets[2].positions, [{ string: 0, fret: 0 }, { string: 1, fret: 2 }, { string: 2, fret: 2 }]);
  // 90 bpm: a quarter note lasts two thirds of a second. The rest and the tie add no target.
  const quarter = 60 / 90;
  const times = targets.map((target) => target.time! / quarter);
  [0, 1, 2, 4, 4.5, 6, 7].forEach((expected, index) => assert.ok(Math.abs(times[index] - expected) < 1e-6, `target ${index} at ${times[index]}`));
  assert.ok(Math.abs(targets[4].duration! / quarter - 0.5) < 1e-6);
  assert.equal(targets[0].data!.notes[0].fret, 0);

  assert.deepEqual(targetsFor(score, 1).map((target) => noteName(target.notes[0])), ['E1', 'G1']);
  assert.deepEqual(targetsFor(score, 7), []);
});

test('the built-in example is valid and playable', () => {
  const score = alphaTab.importer.ScoreLoader.loadAlphaTex(EXAMPLE_TEX, new alphaTab.Settings());
  const targets = targetsFor(score, 0);
  assert.ok(targets.length >= 16);
  assert.ok(targets.some((target) => target.notes.length >= 3), 'has chords');
  assert.ok(targets.some((target) => target.legato), 'has a legato note');
  const board = fretboardFor(score.tracks[0].staves[0]);
  for (const target of targets) for (const midi of target.notes) assert.ok(board.positionsFor(midi).length > 0);
});

test('chords get their names above the tablature', () => {
  const score = alphaTab.importer.ScoreLoader.loadAlphaTex(EXAMPLE_TEX, new alphaTab.Settings());
  assert.deepEqual(targetsFor(score, 0).filter((target) => target.chord).map((target) => target.chord), ['Em', 'Em', 'C', 'G', 'Am', 'Em']);
  annotateChords(score);
  const labels = score.tracks[0].staves[0].bars.map((bar) => bar.voices[0].beats.map((beat) => beat.chord?.name ?? '').filter(Boolean));
  // A repeated chord is named once per bar; single notes carry no name.
  assert.deepEqual(labels, [[], [], [], [], ['Em'], ['C', 'G'], ['Am', 'Em'], []]);
  annotateChords(score);
  assert.equal(score.tracks[0].staves[0].chords!.size, 4, 'annotating twice adds nothing');

  // With a capo the sounding chord is named: a G shape on fret 2 is an A.
  const capo = load(TEX);
  assert.deepEqual(targetsFor(capo, 0).map((target) => target.chord ?? ''), ['', '', 'F#5', '', '', '', '']);
  const shapes = alphaTab.importer.ScoreLoader.loadAlphaTex('\\track "G" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) \\capo 2\n(3.6 2.5 0.4 0.3 0.2 3.1).1 |', new alphaTab.Settings());
  assert.deepEqual(targetsFor(shapes, 0).map((target) => target.chord), ['A']);
});

test('picked chord labels follow changes without converting individual notes into strums',()=>{
  const score=load('\\track "Picking" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2)\n'+
    '0.6.4 2.5.4 2.4.4 0.3.4 | 0.5.8 2.4.8 2.3.8 1.2.8 3.6.8 2.5.8 0.4.8 0.3.8 | 0.5.4 2.5.4 3.5.4 5.5.4 |');
  const staff=score.tracks[0].staves[0];
  const labels=()=>staff.bars.map(b=>b.voices[0].beats.flatMap(t=>t.chord?[t.chord.name]:[]));
  const before=targetsFor(score,0).map(t=>[t.notes,t.time,t.chord]);
  annotateChords(score);
  assert.deepEqual(labels(),[['Em'],['Am','G'],[]]);
  annotateChords(score);
  assert.deepEqual(labels(),[['Em'],['Am','G'],[]]);
  assert.deepEqual(targetsFor(score,0).map(t=>[t.notes,t.time,t.chord]),before);
});

test('a written symbol wins over inferred picking and exercises can opt out',()=>{
  const score=load('\\track "Picking" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2)\n'+
    '0.6.4 2.5.4 2.4.4 0.3.4 |');
  const staff=score.tracks[0].staves[0],beats=staff.bars[0].voices[0].beats;
  annotateChords(score,false);
  assert.ok(beats.every(b=>!b.hasChord));
  const chord=new alphaTab.model.Chord();
  chord.name='Em7';
  staff.addChord('source',chord);
  beats[0].chordId='source';
  annotateChords(score);
  assert.deepEqual(beats.filter(b=>b.hasChord).map(b=>b.chord?.name),['Em7']);
});

test('playback targets follow repeats and the tempo map', () => {
  const tex = `\\tempo 120
\\track "Gitarre" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2)
\\ro 0.6.4 3.6.4 0.5.4 2.5.4 | \\rc 2 0.4.2 2.4.2 | 0.3.1 |`;
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex, settings);
  const generator = new alphaTab.midi.MidiFileGenerator(score, settings, new alphaTab.midi.AlphaSynthMidiFileHandler(new alphaTab.midi.MidiFile()));
  generator.generate();
  const written = targetsFor(score, 0);
  const played = playbackTargetsFor(score, 0, generator.tickLookup);
  const events = alignmentEvents(score,generator.tickLookup);
  assert.deepEqual(events.map(e=>e.time),played.map(p=>p.time));
  assert.deepEqual(events.map(e=>e.notes),played.map(p=>p.notes));
  assert.equal(written.length, 7);
  assert.equal(played.length, 13, 'the two repeated bars are played twice');
  assert.deepEqual(played.map((target) => noteName(target.notes[0])), ['E2', 'G2', 'A2', 'B2', 'D3', 'E3', 'E2', 'G2', 'A2', 'B2', 'D3', 'E3', 'G3']);
  // 120 bpm: a quarter note is half a second.
  const expected = [0, 0.5, 1, 1.5, 2, 3, 4, 4.5, 5, 5.5, 6, 7, 8];
  played.forEach((target, index) => assert.ok(Math.abs(target.time! - expected[index]) < 0.01, `target ${index} at ${target.time}`));
  assert.ok(Math.abs(played[4].duration! - 1) < 0.01);
  assert.equal(played[6].data, played[0].data, 'both passes point at the same beat of the score');
});

test('media sync maps a lead-in and changing recording tempo in both directions', () => {
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadAlphaTex(EXAMPLE_TEX, settings);
  score.applyFlatSyncPoints([1200, 4350, 7200].map((millisecondOffset, barIndex) => ({
    barIndex, barPosition: 0, barOccurence: 0, millisecondOffset,
  })));
  const generator = new alphaTab.midi.MidiFileGenerator(score, settings,
    new alphaTab.midi.AlphaSynthMidiFileHandler(new alphaTab.midi.MidiFile()));
  generator.generate();
  const lookup = generator.tickLookup;
  for (const [tick, ms] of [[0,1200],[1920,2775],[3840,4350],[5760,5775],[7680,7200]]) {
    assert.ok(Math.abs(lookup.tickToTime(tick, true) - ms) < 1, String(lookup.tickToTime(tick,true)));
    assert.ok(Math.abs(lookup.timeToTick(ms, true) - tick) < 1);
  }
  assert.equal(lookup.tickToTime(3840, false), 3000);
});

test('alignment combines simultaneous sounding notes from GP7 guitar with capo and bass',()=>{
  const score=load(TEX);
  const generator=new alphaTab.midi.MidiFileGenerator(score,new alphaTab.Settings(),
    new alphaTab.midi.AlphaSynthMidiFileHandler(new alphaTab.midi.MidiFile()));
  generator.generate();
  const events=alignmentEvents(score,generator.tickLookup);
  assert.deepEqual(events.filter(e=>e.time===0).flatMap(e=>e.notes).sort((a,b)=>a-b),[28,42]);
});

test('left hand finger annotations survive GP7 import without merging unison strings',()=>{
  const score=load(String.raw`\title "Finger" \tempo 80
\track "Gitarre" \staff{tabs} \tuning (E4 B3 G3 D3 A2 E2)
3.6{lf 1}.4 2.5{lf 4}.4 (5.6 0.5).2 |`);
  const [thumb,ring,unison]=targetsFor(score,0);
  assert.equal(thumb.grip?.[0].finger,0);
  assert.equal(ring.grip?.[0].finger,3);
  assert.equal(unison.grip?.length,2);
  assert.equal(unison.notes.length,1);
});
