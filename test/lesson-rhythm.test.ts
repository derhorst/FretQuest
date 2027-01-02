import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fretboard,GuitarAnalyzer} from 'fretted';
import {course} from '../src/course/course.ts';
import {lessonRounds} from '../src/course/lesson-rounds.ts';
import {repairPlanner,spotPass,startSpot} from '../src/course/spot-practice.ts';
import {lessonMeter,repairPhrase,startingTempo,timedLesson} from '../src/course/lesson-rhythm.ts';
import {handMarks,rhythmAttempt,rhythmPlan,type RhythmVerdict} from '../src/course/rhythm-practice.ts';
import {rhythmClock,rhythmJump,rhythmPosition} from '../src/course/rhythm-clock.ts';
import {recognitionOptions} from '../src/audio/recognition.ts';
import {strictMatcher} from '../src/drills/chord-drill.ts';
import {courseTarget} from '../src/course/course-target.ts';
import {markHint,type TimingMark} from '../src/notation/score-overlay.ts';
import {playStrings} from './strings.ts';

const lesson=(id:string)=>course.find(l=>l.id===id)!;
const board=new Fretboard();
const em=lesson('strum1');

function audioClock(){
  const clicks:number[]=[];
  let cancelled=0;
  const ctx={
    currentTime:0,
    createOscillator:()=>({
      frequency:{},connect:()=>({connect(){}}),start(time:number){clicks.push(time);},
      stop(time?:number){if(time===undefined)cancelled++;}
    }),
    createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}})
  };
  const start=()=>rhythmClock(ctx as unknown as AudioContext,70);
  return {ctx,clicks,start,cancelled:()=>cancelled};
}

test('one count-in leads into consecutive rounds, including a tempo change and a manual restart',()=>{
  const {ctx,clicks,start,cancelled}=audioClock();
  const clock=start();
  const a=clock.startRound(rhythmPlan(em,100),0,0,10);
  assert.equal(rhythmPosition(a).counting,true);
  const down=a.current.downbeat;
  ctx.currentTime=down+4.49;
  const b=clock.startRound(rhythmPlan(em,120),10,0);
  assert.ok(Math.abs(b.current.downbeat-down-4.8)<1e-8);
  assert.deepEqual(clicks.map(t=>Math.round((t-down)*1000)),[
    -2400,-1800,-1200,-600,0,600,1200,1800,2400,3000,3600,4200,
    4800,5300,5800,6300,6800,7300,7800,8300
  ]);
  assert.equal(rhythmPosition(b).index,8);
  ctx.currentTime=down+4.51;
  assert.equal(rhythmPosition(b).index,9);
  assert.ok(rhythmPosition(b).pulse>.9);
  ctx.currentTime=b.current.downbeat;
  assert.deepEqual(rhythmPosition(b),{index:10,slot:0,counting:false,fraction:0,pulse:1});
  clock.stop();
  assert.equal(cancelled(),clicks.length);
  const resumed=start().startRound(rhythmPlan(em,120),10,5);
  assert.equal(rhythmPosition(resumed).counting,true);
  assert.equal(rhythmPosition(resumed).index,15);
  assert.ok(Math.abs(resumed.current.end-resumed.current.downbeat-2)<1e-8);
});

test('seeking to an upstroke keeps the live beat, while a paused selection counts in',()=>{
  const {ctx,clicks,start}=audioClock();
  const plan=rhythmPlan(em,100);
  const a=start().startRound(plan,0,0,10);
  assert.equal(rhythmJump(4,a).anchor,undefined);
  ctx.currentTime=a.current.downbeat+.75;
  const jump=rhythmJump(4,a);
  const first=clicks.length;
  const b=start().startRound(plan,0,jump.step,10,jump.anchor);
  assert.equal(rhythmPosition(b).index,4);
  assert.equal(rhythmPosition(b).counting,false);
  assert.deepEqual(clicks.slice(first).map(t=>Math.round((t-a.current.downbeat)*1000)),[1200,1800,2400,3000,3600,4200]);
  ctx.currentTime=b.current.attack;
  assert.equal(rhythmPosition(b).slot,7);
  assert.equal(rhythmPosition(b).pulse,1);
  ctx.currentTime+=.301;
  assert.equal(rhythmPosition(b).index,5);
  const paused=rhythmJump(4);
  const c=start().startRound(plan,0,paused.step,10,paused.anchor);
  assert.equal(rhythmPosition(c).counting,true);
  assert.equal(rhythmPosition(c).index,4);
  assert.ok(Math.abs(c.current.attack-c.current.countStart!-2.7)<1e-8);
});

test('score movement depends on audio time, with no pulse on silent counts or wait for a late verdict',()=>{
  const {ctx,start}=audioClock();
  const clock=start();
  const plan=rhythmPlan(lesson('time2'),60);
  const next=plan.times.length;
  const a=clock.startRound(plan,0,0,next);
  ctx.currentTime=a.current.downbeat+1;
  const held=rhythmPosition(a);
  assert.equal(held.index,0);
  assert.equal(held.pulse,0);
  assert.ok(Math.abs(held.fraction-.5)<1e-8);
  ctx.currentTime=a.current.end+.06;
  const pending=rhythmPosition(a);
  assert.equal(pending.index,next);
  assert.ok(pending.fraction>0&&pending.pulse>0);
  const b=clock.startRound(plan,next,0);
  assert.deepEqual(rhythmPosition(b),pending);
});

test('every timed lesson pulses only on written attacks and keeps the final beat of each bar',()=>{
  for(const l of course.filter(timedLesson)){
    const {ctx,clicks,start}=audioClock();
    const plan=rhythmPlan(l,80);
    const clock=start();
    const run=clock.startRound(plan,0,0,0);
    for(const [i,t] of plan.times.entries()){
      ctx.currentTime=run.current.downbeat+t;
      const position=rhythmPosition(run);
      assert.equal(position.index,i,l.id);
      assert.ok(position.pulse>.999,l.id);
      assert.equal(position.slot,plan.slots[i%plan.perBar],l.id);
    }
    const repeat=clock.startRound(plan,0,0);
    assert.equal(clicks.length,plan.beats*(1+2*plan.times.length/plan.perBar),l.id);
    ctx.currentTime=repeat.current.downbeat;
    assert.equal(rhythmPosition(repeat).index,0,l.id);
    assert.equal(rhythmPosition(repeat).counting,false,l.id);
  }
});

test('only pulse exercises require the clock, including their variations and recovery bars',()=>{
  for(const id of ['time2','time4','beat2','beat3','strum1','groove3','finger4','blues3','final1'])
    assert.ok(timedLesson(lesson(id)),id);
  for(const id of ['sound1','open2','start1','scale1','caged1','ear1'])
    assert.ok(!timedLesson(lesson(id)),id);
  for(const original of course.filter(timedLesson)){
    for(const {lesson:l} of lessonRounds(original,'standard')){
      const {perBar,free}=lessonMeter(l);
      assert.equal(free,false,l.id);
      for(const row of [l,{...l,...repairPhrase(l,perBar-1)}]){
        const plan=rhythmPlan(row,55);
        assert.equal(row.steps.length%perBar,0,l.id);
        for(const [i,t] of plan.times.entries()){
          const bars=Math.floor(i/perBar);
          assert.ok(Math.abs(t-bars*plan.bar-plan.beat*plan.slots[i%perBar]/plan.division)<1e-6,l.id);
          if(i)assert.ok(t-plan.times[i-1]>plan.window*2,l.id);
        }
      }
    }
  }
});

test('alternate picking builds up to the full D-string pattern with one down-up pair per click',()=>{
  const l=lesson('beat2');
  assert.equal(startingTempo(l),45);
  assert.equal(startingTempo(l,72),72);
  const rounds=lessonRounds(l,'standard');
  assert.equal(rounds.length,5);
  for(const [i,{lesson:pass}] of rounds.entries()){
    assert.deepEqual(pass.steps,(i<2?'40 42 40 42 40 42 40 42':'40 42 43 42 40 42 43 42').split(' '));
    const plan=rhythmPlan(pass,45);
    assert.equal(plan.onTime,.22);
    assert.deepEqual(plan.labels,['1','1 &','2','2 &','3','3 &','4','4 &']);
    assert.deepEqual(handMarks(pass,plan,0),[...'↓↑↓↑↓↑↓↑']);
  }
  assert.deepEqual(lessonRounds(l,'short')[0].lesson.steps,rounds[2].lesson.steps);
  assert.notEqual(rounds[0].lesson.tip,rounds[2].lesson.tip);
});

test('the beat strip keeps silent strokes and picking fingers aligned with the current bar',()=>{
  const marks=(id:string,index=0)=>handMarks(lesson(id),rhythmPlan(lesson(id),60),index);
  assert.deepEqual(marks('strum1'),['↓','–','↓','–','↓','–','↓','↑']);
  assert.deepEqual(marks('beat1'),['↓','↓','↓','↓']);
  assert.deepEqual(marks('pick2'),['p','i','p','m','p','i','p','m']);
  assert.equal(marks('beat3')?.length,6);
  assert.equal(marks('time2'),undefined);
  const twoBars={...lesson('pick2'),steps:'60 30 40 20 60 30 40 20 50 10 40 30 50 10 40 30'.split(' ')};
  assert.deepEqual(handMarks(twoBars,rhythmPlan(twoBars,55),10),['p','a','p','i','p','a','p','i']);
});

test('counts and intervals match downstrokes, skipped beats, waltzes and compound time',()=>{
  const plan=rhythmPlan(em,60);
  assert.deepEqual(plan.labels,['1','2','3','4','4 &']);
  assert.deepEqual(plan.times,[0,1,2,3,3.5,4,5,6,7,7.5]);
  assert.deepEqual(rhythmPlan(lesson('groove1'),60).labels,['1','2','2 &','3 &','4']);
  assert.deepEqual(rhythmPlan(lesson('time2'),60).labels,['1','3']);
  assert.equal(rhythmPlan(lesson('time3'),60).bar,3);
  const six=rhythmPlan(lesson('beat3'),60);
  assert.equal(six.beats,2);
  assert.equal(six.times[3],1);
  assert.deepEqual(six.labels,['1','2','3','4','5','6']);
});

test('screen taps keep the original pulse after skipped, extra, early and late attacks',()=>{
  const plan=rhythmPlan(em,60);
  function taps(times:number[],from=0){
    const results:RhythmVerdict[]=[];
    const run=rhythmAttempt(plan,from,em.steps.map(()=>({notes:[40]})),undefined,{},r=>results.push(r));
    for(const t of times)run.touch(t,true);
    return results.map(r=>r.type);
  }
  assert.deepEqual(taps([-1,...plan.times]),Array(10).fill('hit'));
  assert.deepEqual(taps([0,1,2,3,4,5]),['hit','hit','hit','hit','missed','hit','hit']);
  assert.deepEqual(taps([0,.5,1]),['hit','extra','hit']);
  assert.deepEqual(taps([0,.8,2]),['hit','early','hit']);
  assert.deepEqual(taps([0,1.2,2]),['hit','late','hit']);
  assert.deepEqual(taps([4,5]),[...Array(5).fill('missed'),'hit','hit']);
  assert.deepEqual(taps([0,1,2,3,3.5],5),Array(5).fill('hit'));
});

test('every timed lesson and variation can skip whole bars and rejoin on the last attack',()=>{
  for(const original of course.filter(timedLesson)){
    for(const {lesson:l} of lessonRounds(original,'standard')){
      const plan=rhythmPlan(l,85);
      const results:RhythmVerdict[]=[];
      const steps:number[]=[];
      const run=rhythmAttempt(plan,0,l.steps.map(step=>courseTarget(step,board)),undefined,{},
        result=>results.push(result),step=>steps.push(step));
      const last=plan.times.at(-1)!;
      run.touch(last,true);
      run.touch(last+1,false);
      run.touch(last+2,true);
      assert.deepEqual(steps,plan.times.map((_,i)=>i),l.id);
      assert.deepEqual(results.map(r=>r.type),[...Array(l.steps.length-1).fill('missed'),'hit'],l.id);
    }
  }
});

test('score dots follow the written steps after a restart and ignore extra taps',()=>{
  const pickup=lesson('walk3');
  const plan=rhythmPlan(pickup,60);
  const marks=new Map<number,TimingMark>();
  const run=rhythmAttempt(plan,4,pickup.steps.map(step=>courseTarget(step,board)),undefined,{},
    ()=>{},(step,mark)=>marks.set(step,mark));
  run.touch(.02,true);
  run.touch(.45,true);
  assert.deepEqual([...marks.keys()],[4]);
  run.touch(.73,true);
  run.touch(2.28,true);
  run.touch(3.4,false);
  run.touch(4,true);
  assert.deepEqual([...marks.keys()],[4,5,6,7,8]);
  assert.deepEqual([...marks.values()].map(m=>m.result),['onTime','early','late','missed','onTime']);
  assert.deepEqual([...marks.values()].map(markHint),[
    '✓ Correct · 20 ms late','270 ms early','280 ms late','Skipped','✓ Correct · 0 ms · exactly on time'
  ]);
});

test('free practice shows the verdict without inventing timing information',()=>{
  assert.equal(markHint({result:'wrong'}),'✕ Wrong');
  assert.equal(markHint({result:'onTime'}),'✓ Correct');
});

function microphone(finalShape:string,offset=0,marks=new Map<number,TimingMark>()){
  const sampleRate=44100;
  const plan=rhythmPlan(em,55);
  const results:RhythmVerdict[]=[];
  const input=new GuitarAnalyzer({sampleRate});
  const run=rhythmAttempt(plan,0,em.steps.map(step=>courseTarget(step,board)),strictMatcher(input),
    recognitionOptions('relaxed'),result=>results.push(result),(step,mark)=>marks.set(step,mark));
  const audio=playStrings(board,plan.times.slice(0,6).map((t,i)=>({
    shape:i===4?finalShape:'022000',at:.4+t+(i===4?offset:0),level:i===4?.65:1
  })),{sampleRate});
  for(let i=0;i<audio.length;i+=128){
    for(const frame of input.push(audio.subarray(i,i+128)))run.frame(frame,frame.time-.4);
  }
  return results.map(r=>r.type);
}

test('the mic scores the actual Em attack time and catches a skipped return stroke',()=>{
  const down=Array(4).fill('hit');
  assert.deepEqual(microphone('xxx000'),[...down,'hit','hit']);
  assert.deepEqual(microphone('xxxxxx'),[...down,'missed','hit']);
  assert.deepEqual(microphone('022000',-.21),[...down,'early','hit']);
  const marks=new Map<number,TimingMark>();
  assert.deepEqual(microphone('x02210',0,marks),[...down,'wrong','hit']);
  assert.equal(marks.get(4)?.result,'wrong');
  assert.ok(Number.isFinite(marks.get(4)?.offset));
  assert.equal(marks.get(5)?.result,'onTime');
  assert.equal(marks.size,6);
});

test('the second mistake offers one directed change and only a worse change replaces it',()=>{
  const plan=repairPlanner(),l=lesson('open2');
  plan.record(l,1,80);
  assert.equal(plan.suggestion(),undefined);
  plan.record(l,3,70);
  assert.deepEqual(plan.suggestion()?.lesson.steps,['E','Em']);
  assert.equal(plan.suggestion()?.bpm,80);
  plan.record(l,5,70);
  for(let i=0;i<3;i++)plan.record(l,2,70);
  assert.deepEqual(plan.suggestion()?.lesson.steps,['E','Em']);
  plan.record(l,2,70);
  assert.deepEqual(plan.suggestion()?.lesson.steps,['Em','E']);
  assert.equal(plan.suggestion()?.errors,4);
  assert.equal(repairPlanner().suggestion(),undefined);
  assert.deepEqual(l.steps,['E','Em','E','Em','E','Em']);
});

test('different slips in one bar count together, without merging other bars or variations',()=>{
  const plan=repairPlanner(),l=lesson('time1');
  plan.record(l,5,80,4);
  plan.record(l,2,80,4);
  plan.record({...l,steps:l.steps.map(s=>s==='Em'?'Am':'Em')},5,80,4);
  assert.equal(plan.suggestion(),undefined);
  plan.record(l,7,70,8);
  const spot=plan.suggestion()!;
  assert.equal(spot.bar,6);
  assert.equal(spot.errors,2);
  assert.deepEqual(spot.lesson.steps,['Em','Em','Am','Am']);
  assert.equal(spot.lesson.strum,l.strum);
});

test('the same change across bars offers a single representative bar in its original rhythm',()=>{
  const plan=repairPlanner(),l=lesson('time1');
  plan.record(l,2,80);
  plan.record(l,6,80);
  const spot=plan.suggestion()!;
  assert.deepEqual(spot.change,['Em','Am']);
  assert.deepEqual(spot.lesson.steps,['Em','Em','Am','Am']);
  assert.equal(spot.errors,2);
  assert.equal(spot.lesson.strum,l.strum);
});

test('a later mistake on the downbeat expands a single bar to include the approach',()=>{
  const plan=repairPlanner(),l=lesson('time4');
  plan.record(l,5,80);
  plan.record(l,4,80);
  const spot=plan.suggestion()!;
  assert.deepEqual(spot.lesson.steps,['D','D','Em','Em']);
  assert.equal(spot.bar,3);
  assert.equal(spot.errors,2);
});

test('spot practice preserves the pickup bar, held fingers and the 6/8 pulse',()=>{
  const plan=repairPlanner(),l=lesson('beat3');
  for(let i=0;i<2;i++)plan.record(l,6,55);
  const spot=plan.suggestion()!;
  assert.equal(spot.bar,2);
  assert.deepEqual(spot.lesson.steps,l.steps);
  assert.deepEqual(spot.lesson.picking,['Am','C']);
  assert.equal(rhythmPlan(spot.lesson,55).beats,2);
  const strings=repairPlanner();
  for(let i=0;i<2;i++)strings.record(lesson('sound1'),3,80);
  assert.equal(strings.suggestion()?.grip,'Em');
  assert.deepEqual(strings.suggestion()?.lesson.steps,['52','42']);
});

test('chord rounds use only genuine changes, include extra attempts and keep the anchor fingering',()=>{
  const plan=repairPlanner();
  plan.change('','A',45,2);
  plan.change('A','A',45,2);
  plan.change('D','A',45,1,true);
  plan.change('A','D',50,1,true);
  assert.equal(plan.suggestion(),undefined);
  plan.change('D','A',55,1,true);
  assert.deepEqual(plan.suggestion()?.lesson.steps,['D','AnchorA']);
  assert.equal(plan.suggestion()?.bpm,55);
  const phrase=plan.suggestion()!.lesson;
  const clock=rhythmPlan(phrase,60);
  assert.equal(lessonMeter(phrase).meter,'2 4');
  assert.equal(clock.bar,2);
  assert.deepEqual(clock.times,[0,1]);
  assert.deepEqual(clock.counts,['1','2']);
  plan.change('Em','C',150,3);
  assert.deepEqual(plan.suggestion()?.lesson.steps,['Em','C']);
  assert.equal(plan.suggestion()?.bpm,150);
});

test('two full clean passes restore tempo, two more finish and a mistake resets only the streak',()=>{
  const initial=startSpot(80);
  assert.equal(initial.bpm,60);
  assert.equal(startSpot(35).bpm,30);
  const first=spotPass(initial,true);
  assert.equal(first.clean,1);
  assert.equal(first.bpm,60);
  assert.deepEqual(spotPass(first,false),initial);
  const full=spotPass(first,true);
  assert.deepEqual(full,{bpm:80,target:80,clean:0,done:false});
  assert.deepEqual(spotPass(spotPass(full,true),false),full);
  const done=spotPass(spotPass(full,true),true);
  assert.equal(done.done,true);
  assert.equal(spotPass(done,false),done);
});

test('starting tempo honors lesson defaults and stays inside the adaptive range',()=>{
  assert.equal(startingTempo(em),55);
  assert.equal(startingTempo(lesson('time3')),80);
  assert.equal(startingTempo(em,Number.NaN),55);
  assert.equal(startingTempo(em,86.8),87);
  assert.equal(startingTempo(em,0),35);
  assert.equal(startingTempo(em,130),120);
});

test('a pickup can be late or missing without blocking the next downbeat',()=>{
  const pickup=lesson('walk3');
  assert.equal(startingTempo(pickup),60);
  assert.equal(startingTempo(pickup,78),78);
  const plan=rhythmPlan(pickup,60);
  const results:RhythmVerdict[]=[];
  const attempt=rhythmAttempt(plan,0,pickup.steps.map(step=>courseTarget(step,board)),undefined,{},r=>results.push(r));
  for(const time of [0,1.19,2,3.28,4,5,6,8,9])attempt.touch(time,true);
  assert.deepEqual(results.map(r=>r.type),['hit','hit','hit','late','hit','hit','hit','missed','hit','hit']);
  attempt.touch(20,true);
  assert.deepEqual(results.slice(10).map(r=>r.type),[...Array(10).fill('missed'),'hit']);
  attempt.touch(40,false);
  assert.equal(results.length,pickup.steps.length);
  assert.equal(results.at(-1)?.type,'missed');
});

test('a whole bar of wrong microphone chords does not interrupt the next downbeat',()=>{
  const plan=rhythmPlan(em,60);
  const results:RhythmVerdict[]=[];
  const input=new GuitarAnalyzer({sampleRate:48000});
  const run=rhythmAttempt(plan,0,em.steps.map(step=>courseTarget(step,board)),strictMatcher(input),
    recognitionOptions('relaxed'),result=>results.push(result));
  const audio=playStrings(board,plan.times.slice(0,6).map((t,i)=>({at:.4+t,shape:i<5?'x02210':'022000'})));
  for(let i=0;i<audio.length;i+=512){
    for(const frame of input.push(audio.subarray(i,i+512)))run.frame(frame,frame.time-.4);
  }
  assert.deepEqual(results.map(r=>r.type),[...Array(5).fill('wrong'),'hit']);
});

test('the microphone can rejoin on the next chord after a missing bass pickup',()=>{
  const pickup=lesson('walk3');
  const plan=rhythmPlan(pickup,60);
  const results:RhythmVerdict[]=[];
  const input=new GuitarAnalyzer({sampleRate:48000});
  const run=rhythmAttempt(plan,0,pickup.steps.map(step=>courseTarget(step,board)),strictMatcher(input),
    recognitionOptions('relaxed'),result=>results.push(result));
  const audio=playStrings(board,[0,1,2,4,5].map(t=>({at:.4+t,shape:t<3?'320003':'022000'})));
  for(let i=0;i<audio.length;i+=512){
    for(const frame of input.push(audio.subarray(i,i+512)))run.frame(frame,frame.time-.4);
  }
  assert.deepEqual(results.map(r=>r.type),['hit','hit','hit','missed','hit','hit']);
});
