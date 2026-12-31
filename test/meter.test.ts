import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {detectMeter} from '../player/src/sync/meter.ts';
import {TimeMap} from '../player/src/sync/sync.ts';
import {showChordLengths,textScore} from '../player/src/notation/text-score.ts';
import {recordingTimeline,playbackTargetsFor} from '../player/src/notation/score.ts';
import {cursorPoints} from '../player/src/sync/recording-cursor.ts';

const anchors=Array.from({length:10},(_,bar)=>({bar,seconds:bar*2+.01*bar**2}));
function pattern(accents:number[]){
  const signal=new Float32Array(4000);
  for(const [i,a] of anchors.slice(0,-1).entries()){
    const bar=anchors[i+1].seconds-a.seconds;
    accents.forEach((v,j)=>signal[Math.round(200*(a.seconds+j*bar/accents.length))]=v);
  }
  return signal;
}
test('local pulse distinguishes simple and compound meters despite tempo drift',()=>{
  assert.equal(detectMeter(anchors,pattern([1,.6,.8,.6])),'4/4');
  assert.equal(detectMeter(anchors,pattern([1,.7,.7])),'3/4');
  assert.equal(detectMeter(anchors,pattern([1,.5,.5,.9,.5,.5])),'6/8');
});
test('short, silent or ambiguous recordings do not impose a meter',()=>{
  assert.equal(detectMeter(anchors,pattern([0])),undefined);
  assert.equal(detectMeter(anchors,pattern([1,1,1,1,1,1])),undefined);
  assert.equal(detectMeter(anchors.slice(0,4),pattern([1,.6,.8,.6])),undefined);
});
test('ties cross the displayed barline while cursor and scoring retain the mapped attack',()=>{
  const score=textScore('C G');
  const lookup=recordingTimeline(score,new at.Settings());
  const bars=lookup.masterBars.map(b=>({label:'',time:lookup.tickToTime(b.start,false)/1000}));
  bars.push({label:'',time:lookup.tickToTime(lookup.masterBars[1].end,false)/1000});
  const map=new TimeMap(bars,8);
  const staff=score.tracks[0].staves[0];
  for(const meter of ['4/4','3/4','6/8'] as const){
    const w=meter==='4/4'?8:6;
    map.meter=meter;
    for(let i=1;i<2*w;i++){
      const change=4*i/w;
      map.restore([0,change,8].map((seconds,bar)=>({seconds,bar})));
      showChordLengths(score,map);
      for(const bar of staff.bars){
        const m=bar.masterBar;
        assert.equal(m.timeSignatureNumerator+'/'+m.timeSignatureDenominator,meter);
        assert.equal(bar.voices[0].beats.at(-1)!.displayEnd,w*480);
      }
      const played=playbackTargetsFor(score,0,lookup);
      assert.equal(played.length,2);
      assert.ok(Math.abs(map.media(played[1].time!)-change)<.002);
      const points=cursorPoints(staff,lookup,map);
      assert.ok(points.some(p=>Math.abs(p.seconds-4)<.003));
      assert.ok(points.some(p=>p.beat===played[1].data && Math.abs(p.seconds-change)<.003));
    }
  }
  showChordLengths(score,null);
  assert.deepEqual(staff.bars.map(b=>b.voices[0].beats.length),[1,1]);
  assert.equal(showChordLengths(textScore('| C | G |'),map),false);
});
