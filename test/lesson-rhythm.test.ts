import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fretboard,GuitarAnalyzer} from 'fretted';
import {course} from '../src/course/course.ts';
import {lessonRounds} from '../src/course/lesson-rounds.ts';
import {lessonMeter,repairPlanner,repairPhrase,startingTempo,timedLesson} from '../src/course/lesson-rhythm.ts';
import {handMarks,rhythmAttempt,rhythmPlan,type RhythmVerdict} from '../src/course/rhythm-practice.ts';
import {recognitionOptions} from '../src/audio/recognition.ts';
import {strictMatcher} from '../src/drills/chord-drill.ts';
import {courseTarget} from '../src/course/course-target.ts';
import {playStrings} from './strings.ts';

const lesson=(id:string)=>course.find(l=>l.id===id)!;
const board=new Fretboard();
const em=lesson('strum1');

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

test('screen taps require the offbeat, reject extras and can resume on the second bar',()=>{
  const plan=rhythmPlan(em,60);
  function taps(times:number[],from=0){
    const results:RhythmVerdict[]=[];
    const run=rhythmAttempt(plan,from,em.steps.map(()=>({notes:[40]})),undefined,{},r=>results.push(r));
    for(const t of times)run.touch(t,true);
    run.touch(9,false);
    return results.map(r=>r.type);
  }
  assert.deepEqual(taps([-1,...plan.times]),Array(10).fill('hit'));
  assert.deepEqual(taps([0,1,2,3,4,5]),['hit','hit','hit','hit','missed']);
  assert.deepEqual(taps([0,.5,1]),['hit','extra']);
  assert.deepEqual(taps([0,.8]),['hit','early']);
  assert.deepEqual(taps([0,1.2]),['hit','late']);
  assert.deepEqual(taps([0,1,2,3,3.5],5),Array(5).fill('hit'));
});

function microphone(finalShape:string,offset=0){
  const sampleRate=44100;
  const plan=rhythmPlan(em,55);
  const results:RhythmVerdict[]=[];
  const input=new GuitarAnalyzer({sampleRate});
  const run=rhythmAttempt(plan,0,em.steps.map(step=>courseTarget(step,board)),strictMatcher(input),
    recognitionOptions('relaxed'),result=>results.push(result));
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
  assert.deepEqual(microphone('xxxxxx'),[...down,'missed']);
  assert.deepEqual(microphone('022000',-.21),[...down,'early']);
  assert.deepEqual(microphone('x02210'),[...down,'wrong']);
});

test('the second mistake queues a phrase, and only a worse transition replaces it',()=>{
  const plan=repairPlanner(),l=lesson('open2');
  assert.equal(plan(l,1),undefined);
  assert.deepEqual(plan(l,1)?.steps,repairPhrase(l,1).steps);
  assert.equal(plan(l,1),undefined);
  for(let i=0;i<3;i++)assert.equal(plan(l,2),undefined);
  assert.deepEqual(plan(l,2)?.steps,repairPhrase(l,2).steps);
  assert.equal(repairPlanner()(l,2),undefined);
});

test('starting tempo honors lesson defaults and stays inside the adaptive range',()=>{
  assert.equal(startingTempo(em),55);
  assert.equal(startingTempo(lesson('time3')),80);
  assert.equal(startingTempo(em,Number.NaN),55);
  assert.equal(startingTempo(em,86.8),87);
  assert.equal(startingTempo(em,0),35);
  assert.equal(startingTempo(em,130),120);
});
