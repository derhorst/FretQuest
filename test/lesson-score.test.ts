import test from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {Fretboard} from 'fretquest';
import {course} from '../player/src/course.ts';
import {courseTarget} from '../player/src/course-target.ts';
import {lessonScore} from '../player/src/lesson-score.ts';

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
