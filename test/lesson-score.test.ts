import test from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {Fretboard} from 'fretted';
import {course} from '../src/course/course.ts';
import {courseTarget} from '../src/course/course-target.ts';
import {lessonScore,lessonScroll} from '../src/course/lesson-score.ts';
import {lessonPosition,lessonRounds} from '../src/course/lesson-rounds.ts';
import {recoverySteps} from '../src/progress/training.ts';

test('a score click selects the exact note across rounds of different lengths',()=>{
  const rounds=[3,5,2].map(n=>({lesson:{...course[0],steps:Array(n).fill('60')}}));
  assert.deepEqual(lessonPosition(rounds,0),{round:0,index:0});
  assert.deepEqual(lessonPosition(rounds,3),{round:1,index:0});
  assert.deepEqual(lessonPosition(rounds,7),{round:1,index:4});
  assert.deepEqual(lessonPosition(rounds,9),{round:2,index:1});
  for(const step of [-1,2.1,10])assert.equal(lessonPosition(rounds,step),undefined);
});

const board=new Fretboard();
test('a round change keeps visible rows still and only scrolls by the missing space',()=>{
  assert.equal(lessonScroll(490,700,64,720),0);
  assert.equal(lessonScroll(490,717,64,720),0);
  const delta=lessonScroll(570,762,64,720);
  assert.equal(delta,50);
  assert.equal(lessonScroll(670-delta,762-delta,64,720),0);
  // When both rows cannot fit, keep the current chord name below the header.
  assert.equal(lessonScroll(100,320,64,220),28);
  assert.equal(lessonScroll(45,180,64,220),-27);
});

test('repair phrases continue the round numbering on a separate staff with their own cursor steps',()=>{
  for(const [id,count] of [['pick2',5],['time4',3]] as const){
    const planned=lessonRounds(course.find(l=>l.id===id)!,'standard').map(r=>r.lesson);
    const original=lessonScore(planned,board)!;
    const lesson=planned[0];
    const steps=recoverySteps(lesson.steps,1);
    const repair=lessonScore({...lesson,steps},board,original)!;
    const score=at.importer.ScoreLoader.loadAlphaTex(repair.tex,new at.Settings());
    assert.equal(score.masterBars[0].section?.text,'Round '+(count+1));
    assert.equal(score.masterBars[0].barNumber,id==='pick2'?6:25);
    assert.equal(repair.duration,original.duration);
    assert.equal(repair.labels.length,steps.length);
    assert.equal(score.tracks[0].staves[0].bars.flatMap(b=>b.voices[0].beats).filter(b=>!b.isRest).length,steps.length);
    assert.equal(original.labels.length,planned.flatMap(r=>r.steps).length);
  }
});

test('a focused passage uses the original bar number with no added round heading',()=>{
  const lesson=course.find(l=>l.id==='time1')!;
  const part=lessonScore({...lesson,steps:lesson.steps.slice(4,8)},board,{barCount:5})!;
  const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
  assert.equal(score.masterBars.length,1);
  assert.equal(score.masterBars[0].barNumber,6);
  assert.equal(score.masterBars[0].section,null);
  assert.equal(part.continuation,false);
  assert.deepEqual(part.labels,['Em','Em','Am','Am']);
});

test('the score spans the entire exercise, with named rounds and no cursor steps for rests',()=>{
  const rounds=lessonRounds(course.find(l=>l.id==='time1')!,'standard').map(r=>r.lesson);
  const repair={...rounds[0],steps:['Em','Am','Em']};
  const full=[...rounds,repair,repair];
  const part=lessonScore(full,board)!;
  const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
  const bars=score.tracks[0].staves[0].bars;
  assert.deepEqual(score.masterBars.flatMap(b=>b.section?[[b.index,b.section.text]]:[]),
    [[0,'Round 1'],[4,'Round 2'],[8,'Round 3'],[12,'Round 4'],[13,'Round 5']]);
  assert.deepEqual(part.labels,full.flatMap(r=>r.steps));
  assert.equal(bars.flatMap(b=>b.voices[0].beats).filter(b=>!b.isRest).length,part.labels.length);
  assert.equal(lessonScore([...rounds,{...repair,recall:true}],board),undefined);
});
test('all guided sequences have exact tabs except ear and recall tasks',()=>{
  for(const lesson of course){
    const part=lessonScore(lesson,board);
    if(lesson.recall||lesson.id.startsWith('ear')){
      assert.equal(part,undefined,lesson.id);
      continue;
    }
    assert.ok(part,lesson.id);
    const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
    const bars=score.tracks[0].staves[0].bars;
    const beats=bars.flatMap(b=>b.voices[0].beats).filter(b=>!b.isRest);
    assert.equal(beats.length,lesson.steps.length,lesson.id);
    lesson.steps.forEach((step,i)=>{
      const target=courseTarget(step,board);
      assert.deepEqual(beats[i].notes.map(n=>[n.string-1,n.fret]).sort(),
        target.positions.map(p=>[p.string,p.fret]).sort(),lesson.id+' '+step);
      if(lesson.id.startsWith('gym'))assert.equal(beats[i].notes[0].isHammerPullDestination,i%2===1);
    });
    if(lesson.id==='beat3')assert.equal(score.masterBars[0].timeSignatureNumerator,6);
  }
});
test('E major and E minor shows the changing order across rounds with no extra rests',()=>{
  const rounds=lessonRounds(course.find(l=>l.id==='open2')!,'standard').map(r=>r.lesson);
  const part=lessonScore(rounds,board)!;
  assert.equal(part.free,true);
  assert.deepEqual(part.labels,rounds.flatMap(r=>r.steps));
  assert.deepEqual(part.labels.slice(4,10),['E','Em','Em','Em','E','E']);
  const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
  const beats=score.tracks[0].staves[0].bars.flatMap(b=>b.voices[0].beats);
  assert.equal(beats.length,part.labels.length);
  assert.deepEqual(beats.map(b=>b.notes.find(n=>n.string===4)!.fret),part.labels.map(name=>name==='E'?1:0));
});
test('First play-along pairs a bass note and chord in each measure',()=>{
  const part=lessonScore(course.find(l=>l.id==='final1')!,board)!;
  const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
  assert.equal(score.masterBars.length,5);
  assert.deepEqual(part.labels.slice(0,2),['','Em']);
  for(const bar of score.tracks[0].staves[0].bars){
    assert.deepEqual(bar.voices[0].beats.map(b=>b.duration),[2,2]);
  }
});
test('guided rhythm studies have the prescribed meter and attack lengths',()=>{
  for(const [id,bars,beats,duration] of [['time2',8,4,2],['time3',4,3,4],['study4',8,4,4]] as const){
    const part=lessonScore(course.find(l=>l.id===id)!,board)!;
    const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
    assert.equal(part.duration,duration);
    assert.equal(score.masterBars.length,bars);
    for(const bar of score.masterBars){
      assert.equal(bar.timeSignatureNumerator,beats);
      assert.equal(bar.timeSignatureDenominator,4);
    }
    for(const bar of score.tracks[0].staves[0].bars){
      assert.deepEqual(bar.voices[0].beats.map(b=>b.duration),Array(beats*duration/4).fill(duration));
    }
  }
});
