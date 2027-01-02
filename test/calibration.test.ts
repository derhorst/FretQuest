import assert from 'node:assert/strict';
import { test } from 'node:test';
import {clickFrequency} from '../src/audio/count-in.ts';
import { CALIBRATION_BEAT, CALIBRATION_BEATS, CALIBRATION_LEAD_IN, SpeakerClicks, SPEAKER_BEATS, SPEAKER_BEAT, TapCollector, clickOf, evaluateTaps } from '../src/audio/calibration.ts';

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
  assert.deepEqual(taps.clicks, Array.from({ length: 8 }, (_, index) => index + 2));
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

function speakerTest(delay:number,kind:'clicks'|'silence'|'steady'|'wrong'|'scattered'|'single',rate=48000){
  const clicks=new SpeakerClicks();
  const chunk=new Float32Array(512);
  for(let start=0;start<rate*SPEAKER_BEATS*SPEAKER_BEAT;start+=chunk.length){
    for(let i=0;i<chunk.length;i++){
      const time=(start+i)/rate;
      const beat=Math.floor(time/SPEAKER_BEAT);
      const age=time-beat*SPEAKER_BEAT-delay-(kind==='scattered'?beat*.054:0);
      const hz=clickFrequency((beat%2===0)!==(kind==='wrong'));
      const level=kind==='steady'?1:kind==='silence'||(kind==='single'&&beat!==0)||age<0?0:
        Math.min(age/.002,1)*Math.exp(-age*110);
      chunk[i]=.02*level*Math.sin(2*Math.PI*age*hz)+.0001*Math.cos(2*Math.PI*270*time);
    }
    clicks.add(chunk,(start+chunk.length)/rate,rate);
  }
  return clicks.taps.map(t=>t.offset);
}

test('speaker measurement follows the audio clock across sample rates and long delays',()=>{
  for(const [rate,delay] of [[44100,.03],[48000,.128],[96000,.41]]){
    const hits=speakerTest(delay,'clicks',rate);
    assert.equal(hits.length,6);
    const result=evaluateTaps(hits,true);
    assert.ok(result.ok&&Math.abs(result.latency-delay)<.016);
  }
});
test('speaker calibration rejects missing, unrelated and inconsistent audio',()=>{
  for(const kind of ['silence','single','steady','wrong','scattered'] as const){
    assert.equal(evaluateTaps(speakerTest(.06,kind),true).ok,false,kind);
  }
  assert.ok(evaluateTaps([.05,.05,.052,.054,.21,.23],true).ok);
  assert.equal(evaluateTaps([.52,.54,.52,.52,.51,.51]).ok,false);
});
