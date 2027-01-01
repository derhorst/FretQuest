import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as at from '@coderline/alphatab';
import {Fretboard} from 'fretted';
import {course} from '../src/course/course.ts';
import {courseTarget} from '../src/course/course-target.ts';
import {drills} from '../src/course/ear-drills.ts';
import {lessonScore} from '../src/course/lesson-score.ts';
import {lessonRounds} from '../src/course/lesson-rounds.ts';
import {exampleRhythm,heldGrip,lessonMeter,repairPhrase} from '../src/course/lesson-rhythm.ts';

const board=new Fretboard();
const target=(step:string)=>courseTarget(step,board);
const lesson=(id:string)=>course.find(l=>l.id===id)!;

test('each strum has the same length in the tab and the example, including silent hand movements',()=>{
  for(const l of course.filter(l=>l.strum)){
    const {perBar,attacks}=lessonMeter(l);
    assert.equal(l.strum!.length,8);
    assert.equal(l.steps.length%perBar,0,l.id);
    assert.ok(attacks.every(a=>a.up===(a.slot%2===1)));
    const part=lessonScore(l,board)!;
    const score=at.importer.ScoreLoader.loadAlphaTex(part.tex,new at.Settings());
    const bars=score.tracks[0].staves[0].bars;
    assert.equal(bars.length,l.steps.length/perBar);
    const preview=exampleRhythm(l,60);
    for(const bar of bars){
      const beats=bar.voices[0].beats;
      assert.equal(beats.length,perBar);
      assert.equal(beats.reduce((n,b)=>n+4/b.duration,0),4);
      beats.forEach((beat,i)=>{
        const example=preview[bar.index*perBar+i];
        assert.equal(part.hand[bar.index*perBar+i],example.up?'↑':'↓');
        assert.equal(example.spacing,4/beat.duration);
        assert.equal(example.up,attacks[i].up);
      });
    }
  }
  assert.deepEqual(exampleRhythm(lesson('groove1'),60).slice(0,5).map(a=>a.spacing),[1,.5,1,.5,1]);
});

test('each picking cue belongs to the held shape across variations and repair bars',()=>{
  for(const l of course.filter(l=>l.picking)){
    for(const {lesson:round} of lessonRounds(l,'standard')){
      const {perBar}=lessonMeter(round);
      const repair={...round,...repairPhrase(round,Math.min(perBar,round.steps.length-1))};
      for(const pass of [round,repair]){
        const preview=exampleRhythm(pass,60);
        const part=lessonScore(pass,board)!;
        assert.equal(pass.picking!.length,pass.steps.length/perBar,l.id);
        assert.deepEqual(part.labels.filter(Boolean),pass.picking);
        assert.equal(part.hand.join(''),pass.steps.map(s=>' amippp'[+s[0]]).join(''));
        pass.steps.forEach((step,i)=>{
          const chord=target(pass.picking![Math.floor(i/perBar)]);
          const note=target(step).positions[0];
          assert.ok(chord.positions.some(p=>p.string===note.string&&p.fret===note.fret),l.id+' '+step);
        });
        const seconds=preview.slice(0,perBar).reduce((sum,a)=>sum+a.spacing,0);
        assert.ok(Math.abs(seconds-(perBar===6?2:4))<.001);
      }
    }
  }
});

test('grips shown before the strum already include each picked note',()=>{
  for(const l of course.filter(l=>l.hold==='bar')){
    const {perBar}=lessonMeter(l);
    for(const {lesson:round} of lessonRounds(l,'standard')){
      round.steps.forEach((step,i)=>{
        const held=heldGrip(round,i,perBar);
        const pos=target(step).positions;
        if(pos.length>1)return assert.equal(held,undefined);
        assert.ok(held,l.id+' '+step);
        assert.ok(target(held).positions.some(p=>p.string===pos[0].string&&p.fret===pos[0].fret),l.id);
      });
    }
  }
});

test('upper string shapes have the right notes, bass and fingering',()=>{
  const grips:Record<string,number[]>={
    'C/G':[55,60,64],'C:triad':[60,64,67],'Cm:triad':[60,63,67],'C/E':[64,67,72],
    'F/C':[60,65,69],'G/B':[59,62,67],'Am/C':[60,64,69],'G/D':[62,67,71]
  };
  for(const [shape,notes] of Object.entries(grips)){
    const {positions,notes:played}=target(shape);
    assert.deepEqual(played,notes,shape);
    assert.ok(positions.every(p=>!p.fret||('finger' in p&&p.finger)));
  }
  const steps=lesson('arrange3').steps;
  for(let i=0;i<steps.length;i+=4){
    const tones=target(steps[i+1]).notes;
    assert.equal(target(steps[i]).notes[0],tones[0]);
    assert.equal(target(steps[i+2]).notes[0],tones[2]);
    assert.equal(steps[i+1],steps[i+3]);
  }
});

test('seventh and inversion quizzes match the intervals actually heard',()=>{
  for(const o of drills[15-3].options){
    const notes=target(o.steps[0]).notes;
    const intervals=new Set(notes.map(n=>(n-notes[0])%12));
    assert.deepEqual(intervals,new Set(o.answer==='Major'?[0,4,7]:[0,4,7,10]));
  }
  for(const o of drills[16-3].options){
    const [a,b,c]=o.steps.map(s=>target(s).notes[0]);
    assert.deepEqual([b-a,c-b],o.answer==='Root position'?[4,3]:o.answer==='First inversion'?[3,5]:[5,4]);
  }
});
