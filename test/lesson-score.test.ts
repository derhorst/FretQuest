import test from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {Fretboard} from 'fretted';
import {course} from '../player/src/course/course.ts';
import {courseTarget} from '../player/src/course/course-target.ts';
import {lessonScore} from '../player/src/course/lesson-score.ts';

const board=new Fretboard();
test('Lesson tabs match every required attack and never reveal recall tasks',()=>{
  let count=0;
  for(const lesson of course){
    const part=lessonScore(lesson,board);
    if(lesson.recall||lesson.id.startsWith('ear'))assert.equal(part,undefined);
    if(!part)continue;
    count++;
    const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
    const bars=score.tracks[0].staves[0].bars;
    const beats=bars.flatMap(b=>b.voices[0].beats).filter(b=>!b.isRest);
    assert.equal(beats.length,lesson.steps.length,lesson.id);
    lesson.steps.forEach((step,i)=>{
      const target=courseTarget(step,board);
      assert.deepEqual(beats[i].notes.map(n=>[n.string-1,n.fret]).sort(),
        target.positions.map(p=>[p.string,p.fret]).sort(),lesson.id+' '+step);
    });
    if(lesson.id==='beat3')assert.equal(score.masterBars[0].timeSignatureNumerator,6);
  }
  assert.ok(count>=20);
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
