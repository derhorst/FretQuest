import {strictMatcher} from '../src/drills/chord-drill.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GuitarAnalyzer,Fretboard,WaitModePractice,TempoModePractice} from '../src/engine/index.ts';
import {playStrings} from './strings.ts';

function play(shape:string,interval:number,wrong=false){
  const board=new Fretboard();
  const analyzer=new GuitarAnalyzer({sampleRate:48000,fretboard:board});
  const strings=Array.from(shape,(f,i)=>'x'.repeat(i)+f+'x'.repeat(5-i)).filter(s=>s!=='xxxxxx');
  const shapes=[shape,...strings,shape];
  const judge=new WaitModePractice(strictMatcher(analyzer),shapes.map(s=>({notes:board.notesFromShape(s)})));
  if(wrong)shapes.splice(2,shapes.length-2,strings[2]);
  const audio=playStrings(board,shapes.map((shape,i)=>({shape,at:.15+i*interval})));
  const hits:number[]=[];
  for(let i=0;i<audio.length;i+=128)for(const frame of analyzer.push(audio.subarray(i,i+128))){
    for(const e of judge.process(frame))if(e.type==='hit')hits.push(Math.floor((e.time-.15)/interval));
  }
  return hits;
}

for(const shape of ['022000','xx0232','x32010'])test('ringing strings '+shape,()=>{
  for(const time of [.5,.8])assert.deepEqual(play(shape,time),Array.from({length:shape.replaceAll('x','').length+2},(_,i)=>i));
});
test('a ringing B from Em does not replace a freshly picked B',()=>{
  assert.deepEqual(play('022000',.6,true),[0,1]);
});

test('tempo mode detects a soft high e over ringing strings and rejects a different string',()=>{
  for(const [initial,second,level,correct] of [
    ['0xxxxx','xxxxx0',.2,true],['xxxx0x','xxxxx0',.2,true],
    ['022000','xxxxx0',.8,true],['xxxxx0','xxxxx0',.45,true],
    ['xxxxx0','xxx0xx',.8,false],['022000','xxxx0x',1,false]
  ] as const){
    const analyzer=new GuitarAnalyzer({sampleRate:48000});
    const audio=playStrings(new Fretboard(),[{shape:initial,at:.15},{shape:second,at:.55,level}]);
    const judge=new TempoModePractice(analyzer,[{notes:[64],time:.55}]);
    for(let i=0;i<audio.length;i+=128)for(const frame of analyzer.push(audio.subarray(i,i+128))){
      judge.process(frame,frame.time);
    }
    judge.end();
    assert.equal(judge.results[0],correct?'onTime':'wrong',initial+' → '+second);
  }
});

test('fast picked strings use individual attacks within the strum window',()=>{
  const analyzer=new GuitarAnalyzer({sampleRate:48000});
  const board=new Fretboard();
  const picks=['xx2xxx','xxx0xx','xxxx0x','xxxxx0'].map((shape,i)=>({shape,at:.2+i*.125}));
  const judge=new TempoModePractice(analyzer,picks.map(p=>({notes:board.notesFromShape(p.shape),time:p.at})));
  const audio=playStrings(board,picks);
  for(let i=0;i<audio.length;i+=128)for(const frame of analyzer.push(audio.subarray(i,i+128))){
    judge.process(frame,frame.time);
  }
  judge.end();
  assert.deepEqual(judge.results,picks.map(()=>'onTime'));
});

test('soft high e remains distinct from ringing chord tones in both practice modes',()=>{
  for (const [sampleRate,shape,gap,second,level] of [
    [48000,'022000',.4,'xxxxx0',.22],
    [48000,'02200x',.4,'xxxxx0',.35],
    [44100,'022000',.23,'xxxxx0',.35],
    [44100,'x0221x',.4,'xxxxx0',.22],
    [48000,'022000',.23,'xx2xxx',.6],
    [48000,'022000',.4,'0xxxxx',.35],
    [48000,'022000',.23,'xxxxx1',.35],
    [48000,'x3201x',.23,'xxx0xx',1],
    [48000,'x3201x',.23,'xx2xxx',.6],
    [44100,'022000',.4,'xxxx0x',.35]
  ] as const){
    const time=.15+gap;
    const analyzer=new GuitarAnalyzer({sampleRate});
    const audio=playStrings(new Fretboard(),[{shape,at:.15},{shape:second,at:time,level}],{sampleRate,tail:.38});
    const target={time,notes:[64]};
    const wait=new WaitModePractice(analyzer,[target]);
    const tempo=new TempoModePractice(analyzer,[target]);
    let attacks=0;
    for(let i=0;i<audio.length;i+=128)for(const frame of analyzer.push(audio.subarray(i,i+128))){
      // Arm the exercise after the initial strum but keep the analyser's history.
      if(frame.time<time-.04)continue;
      if(frame.onset)attacks++;
      wait.process(frame);
      tempo.process(frame,frame.time);
    }
    tempo.end();
    const label=sampleRate+' '+shape+' → '+second+' at '+level;
    const expected=second==='xxxxx0';
    assert.equal(wait.finished,expected,label);
    assert.equal(tempo.results[0]==='onTime',expected,label);
    if(expected)assert.equal(attacks,1,label);
  }
});
