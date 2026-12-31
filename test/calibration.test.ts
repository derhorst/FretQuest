import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as alphaTab from '@coderline/alphatab';
import { CALIBRATION_BEAT, CALIBRATION_BEATS, CALIBRATION_LEAD_IN, CALIBRATION_TEX, TapCollector, clickOf, evaluateTaps } from '../player/src/audio/calibration.ts';

test('an attack belongs to the click before it', () => {
  assert.equal(CALIBRATION_BEAT, 0.8);
  assert.deepEqual(clickOf(4 * 0.8 + 0.09), { index: 4, offset: 4 * 0.8 + 0.09 - 3.2 });
  // Even with the latency of wireless headphones ...
  assert.equal(clickOf(5 * 0.8 + 0.35).index, 5);
  assert.ok(Math.abs(clickOf(5 * 0.8 + 0.35).offset - 0.35) < 1e-9);
  // ... while a player slightly ahead of the beat is still counted for the click to come.
  assert.equal(clickOf(6 * 0.8 - 0.05).index, 6);
  assert.ok(Math.abs(clickOf(6 * 0.8 - 0.05).offset + 0.05) < 1e-9);
});

test('taps are collected once per click, after the lead-in', () => {
  const taps = new TapCollector();
  for (let click = 0; click < CALIBRATION_BEATS + 2; click++) taps.add(click * CALIBRATION_BEAT + 0.1);
  taps.add(5 * CALIBRATION_BEAT + 0.3); // a second attack on the same click
  assert.equal(taps.offsets.length, CALIBRATION_BEATS - CALIBRATION_LEAD_IN);
  assert.deepEqual(taps.clicks, Array.from({ length: 12 }, (_, index) => index + 4));
  assert.ok(taps.offsets.every((offset) => Math.abs(offset - 0.1) < 1e-9));
  taps.clear();
  assert.equal(taps.offsets.length, 0);
});

test('the latency is the median delay', () => {
  const steady = [0.08, 0.09, 0.1, 0.085, 0.095, 0.092, 0.088, 0.105, 0.09, 0.091];
  const result = evaluateTaps(steady);
  assert.ok(result.ok);
  assert.ok(Math.abs(result.latency - 0.0905) < 1e-9);
  assert.ok(result.spread < 0.01);
  assert.equal(result.count, 10);

  // Two fumbled attacks do not move it.
  const fumbled = evaluateTaps([...steady, 0.4, -0.1]);
  assert.ok(fumbled.ok && Math.abs(fumbled.latency - 0.0905) < 0.002);

  // A player ahead of the beat on a fast input cannot have negative latency.
  const ahead = evaluateTaps([-0.03, -0.02, -0.04, -0.03, -0.025, -0.035]);
  assert.ok(ahead.ok && ahead.latency === 0);
});

test('too few or scattered taps give no result', () => {
  assert.deepEqual(evaluateTaps([0.1, 0.1, 0.1]), { ok: false, reason: 'tooFew', spread: 0, count: 3 });
  const scattered = evaluateTaps([0.0, 0.3, 0.1, 0.45, 0.2, 0.55, -0.1, 0.35]);
  assert.ok(!scattered.ok && scattered.reason === 'scattered' && scattered.spread > 0.06);
});

test('the click track is sixteen beats of silence', () => {
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadAlphaTex(CALIBRATION_TEX, settings);
  assert.equal(score.tempo, 75);
  assert.equal(score.masterBars.length, 4);
  const generator = new alphaTab.midi.MidiFileGenerator(score, settings, new alphaTab.midi.AlphaSynthMidiFileHandler(new alphaTab.midi.MidiFile()));
  generator.generate();
  const end = generator.tickLookup.tickToTime(4 * 4 * 960) / 1000;
  assert.ok(Math.abs(end - CALIBRATION_BEATS * CALIBRATION_BEAT) < 0.01, `the track lasts ${end} s`);
});
