import {test} from 'node:test';
import assert from 'node:assert/strict';
import {course,recommended,type Progress} from '../src/course/course.ts';
import {lessonRating,starRecord,readStars,starDisplay} from '../src/course/lesson-rating.ts';
import {courseTarget,firstFret} from '../src/course/course-target.ts';
import {Fretboard} from 'fretted';
const board=new Fretboard();

test('two shared lessons lead to six paths with independent finales',()=>{
  const p:Progress={};
  const open=()=>course.filter(l=>recommended(l,p)&&!p[l.id]).map(l=>l.id);
  assert.deepEqual(open(),['start1']);

  p.start1=1;assert.deepEqual(open(),['start2']);
  p.start2=1;assert.deepEqual(open(),['neck1','solo1','chord1','caged1','scale1']);
  for(const l of course.slice(2,-2)){
    assert.equal(recommended(course.at(-1)!,p),!!(p.caged6&&p.scale6));
    assert.ok(recommended(l,p));
    p[l.id]=lessonRating(3,3,1).best;
  }
  assert.deepEqual(open(),['final1','bridge1']);
  delete p.caged6;
  assert.ok(open().includes('final1')&&!open().includes('bridge1'));
  p.caged6=1;delete p.neck4;
  assert.ok(open().includes('bridge1')&&!open().includes('final1'));
});
test('completed attempts earn stars at exact accuracy thresholds, with no hints for the fifth',()=>{
  for(const [hits,n] of [[0,1],[59,1],[60,2],[79,2],[80,3],[89,3],[90,4],[99,4],[100,5]]){
    const result=lessonRating(hits,100-hits,0);
    assert.deepEqual(result,{earned:n,best:n,xp:50*n,percent:hits});
    assert.equal(readStars(starRecord(n)),n);
    assert.equal(starDisplay(n).length,5);
  }
  assert.equal(lessonRating(300,1,0).earned,4);
  assert.equal(lessonRating(20,0,1).earned,4);
});
test('replays show the current grade but preserve the old best and award XP just once',()=>{
  assert.deepEqual([undefined,null,'0','1','3','5','7','junk'].map(readStars),[0,0,0,1,2,2,3,0]);
  const first=lessonRating(36,2,0,readStars('7'));
  assert.deepEqual(first,{percent:94,earned:4,best:4,xp:50});
  const perfect=lessonRating(36,0,0,first.best);
  assert.equal(perfect.xp,50);
  assert.deepEqual(lessonRating(36,18,0,perfect.best),{percent:66,earned:2,best:5,xp:0});
  assert.equal(lessonRating(36,0,0,perfect.best).xp,0);
});
test('every lesson has playable steps on the touch board',()=>{
  assert.equal(new Set(course.map(l=>l.id)).size,course.length);
  for(const l of course){
    assert.ok(l.steps.length);
    const targets=l.steps.map(step=>courseTarget(step,board));
    const frets=targets.filter(t=>t.notes.length===1).map(t=>t.positions[0].fret);
    for(const t of targets){
      const low=firstFret(t.notes.length===1 && /^(scale|bridge|major)/.test(l.id)?frets:t.positions.map(p=>p.fret));
      assert.ok(t.positions.every(p=>p.fret>=low && p.fret<=low+4),l.id);
    }
  }
});
test('all five CAGED forms are C major with C in the bass',()=>{
  for(const form of 'CAGED'){
    const {notes}=courseTarget('C:'+form,board);
    assert.deepEqual(new Set(notes.map(m=>m%12)),new Set([0,4,7]));
    assert.equal(Math.min(...notes)%12,0);
  }
});
test('major scale transposes five frets, including double digit positions',()=>{
  const notes=(id:string)=>course.find(l=>l.id===id)!.steps.map(step=>courseTarget(step,board).notes[0]);
  assert.deepEqual(notes('scale4').map(n=>n+5),notes('scale5'));
  for(const id of ['scale1','scale2','scale3','scale4','scale5','scale6']){
    const n=notes(id);
    assert.deepEqual(n,n.slice().reverse());
  }
});

test('every lesson independently earns stars without completing earlier lessons',()=>{
  for(const l of course){
    const p:Progress={};
    p[l.id]=lessonRating(l.steps.length,0,0,p[l.id]).best;
    assert.deepEqual(p,{[l.id]:5});
  }
});

import {majorLessons,octave,phraseSteps,scaleFinger} from '../src/course/major-course.ts';
test('each G major box covers all strings and resolves to its original tonic without gaps',()=>{
  for(const i of [1,4,5,6,7]){
    const steps=majorLessons[i][2].split(' ');
    const pitches=steps.map(s=>courseTarget(s,board).notes[0]);
    assert.equal(pitches[0]%12,7);
    assert.equal(pitches[0],pitches.at(-1));
    assert.deepEqual(new Set(pitches.map(p=>p%12)),new Set([0,2,4,6,7,9,11]));
    assert.equal(new Set(steps.map(s=>s[0])).size,6);
    for(let j=1;j<pitches.length;j++)assert.ok([1,2].includes(Math.abs(pitches[j]-pitches[j-1])));
    const frets=steps.map(s=>+s.slice(1));
    for(const s of steps){
      const finger=scaleFinger(+s.slice(1),frets,steps.filter(t=>t[0]===s[0]).map(t=>+t.slice(1)));
      assert.ok(finger>=1&&finger<=4);
    }
  }
});
test('motifs repeat the selected pitches before resolving to G',()=>{
  const motif=octave.slice(2,6);
  assert.deepEqual(phraseSteps(motif),[...motif,...motif,octave[0]]);
});

import {grades,ordered,findLessons,nextLesson,lessonLocation} from '../src/course/lesson-map.ts';
test('all lessons appear exactly once in the seven grades and retain their topic identity',()=>{
  assert.equal(grades.length,7);
  assert.equal(ordered.length,course.length);
  assert.deepEqual(new Set(ordered),new Set(course));
  assert.deepEqual(findLessons(ordered,'jazz keys').map(l=>l.id),['jazz3']);
  assert.ok(findLessons(ordered,'caged').some(l=>l.id==='caged3'));
});
test('modules teach prerequisites first and each level assesses three of its own lessons',()=>{
  const seen=new Set<string>();
  for(const [level,g] of grades.entries()){
    assert.equal(g.units.length,5);
    assert.equal(new Set(g.exam).size,3);
    for(const l of g.exam)assert.ok(g.lessons.includes(l),l.id);
    for(const [number,unit] of g.units.entries()){
      assert.equal(unit.lessons.length,4);
      assert.ok(unit.title&&unit.why&&unit.check);
      for(const [position,l] of unit.lessons.entries()){
        assert.ok(unit.objectives[l.id],l.id);
        assert.deepEqual(lessonLocation({...l}),{level:level+1,number:number+1,position:position+1,unit});
        for(const req of l.requires)assert.ok(seen.has(req),l.id+' requires '+req);
        assert.ok(!seen.has(l.id));
        seen.add(l.id);
      }
    }
  }
  assert.equal(seen.size,140);
  assert.deepEqual(findLessons(ordered,'Find your strings'),grades[0].units[0].lessons);
});
test('new grips have the expected pitch classes',()=>{
  for(const [name,pcs] of Object.entries({Fsmall:[5,9,0],G5:[7,2],A5:[9,4],C7:[0,4,10],Dm7:[2,5,9,0],Am7:[9,0,4,7],Gmaj7:[7,11,2,6]})){
    assert.deepEqual(new Set(courseTarget(name,board).notes.map(n=>n%12)),new Set(pcs),name);
  }
});
import {variation,isLegato} from '../src/course/listening.ts';
test('sound checks cover precisely the playable strings between two strums',()=>{
  for(const id of ['sound1','sound2','sound3']){
    const {steps}=course.find(l=>l.id===id)!;
    const chord=courseTarget(steps[0],board);
    assert.equal(steps.at(-1),steps[0]);
    assert.deepEqual(steps.slice(1,-1).map(s=>courseTarget(s,board).notes[0]),chord.notes);
  }
  const a=courseTarget('AnchorA',board);
  assert.deepEqual(a.notes,courseTarget('A',board).notes);
  const index=a.positions.find(p=>p.string===3);
  assert.ok(index && 'finger' in index && index.finger===1);
});
test('listening rounds preserve pitch pools and only legato destinations can skip attacks',()=>{
  for(const l of course.filter(l=>l.id.startsWith('ear'))){
    const original=l.steps.slice();
    assert.deepEqual(variation(l).steps.sort(),original.slice().sort());
    assert.deepEqual(l.steps,original);
  }
  for(const l of course.filter(l=>l.id.startsWith('gym')))
    assert.deepEqual(l.steps.map((_,i)=>isLegato(l,i)),[false,true,false,true,false,true]);
});

import {questions,drills,explainSound} from '../src/course/ear-drills.ts';
test('recognition exercises keep examples aligned with playable steps and offer distinct answers',()=>{
  for(let i=0;i<drills.length;i++){
    const id='ear'+(i+3);
    const lesson=course.find(l=>l.id===id)!;
    for(let n=0;n<12;n++){
      const qs=questions(id);
      assert.equal(qs.length,3);
      assert.equal(new Set(qs.map(q=>q.steps.join(" "))).size,3);
      assert.equal(qs.flatMap(q=>q.steps).length,lesson.steps.length);
      assert.ok(new Set(qs.map(q=>q.answer)).size>=2);
      for(const [j,q] of qs.entries()){
        assert.equal(q.start,j*q.steps.length);
        assert.equal(q.choices.length,new Set(q.choices).size);
        assert.ok(q.choices.includes(q.answer));
        for(const s of q.steps)assert.ok(courseTarget(s,board).notes.length);
      }
    }
  }
});
test('interval direction and size match the audio pitches',()=>{
  const sizes:Record<string,number>={'Minor third':3,'Major third':4,'Perfect fourth':5,'Perfect fifth':7,Octave:12};
  for(const i of [0,3])for(const q of drills[i].options){
    const [a,b]=q.steps.map(s=>courseTarget(s,board).notes[0]);
    assert.equal(b-a,(i===0?1:-1)*sizes[q.answer]);
  }
});

test('Next follows the current lesson order and filters after awarding progress',()=>{
  const [a,b,c]=ordered;
  assert.equal(nextLesson({...a},false,'',false,{}),b);
  assert.equal(nextLesson(a,false,'',true,{[a.id]:3,[b.id]:1}),c);
  assert.equal(nextLesson(a,false,'xyzxyz',false,{}),undefined);
  assert.equal(nextLesson(ordered.at(-1)!,false,'',false,{}),undefined);
  const path=course.filter(l=>l.path===a.path);
  assert.equal(nextLesson(a,true,'',false,{}),path[1]);
  assert.equal(nextLesson(path.at(-1)!,true,'',false,{}),undefined);
});

import {guitarTone} from '../src/course/listening.ts';
test('ear training plucks stay in tune and decay to silence',()=>{
  for(const rate of [44100,48000])for(const midi of [40,45,55,64,76]){
    const samples=guitarTone(midi,rate,1.18);
    assert.equal(samples.length,Math.round(rate*1.18));
    assert.ok(samples.every(x=>Math.abs(x)<=1));
    assert.ok(samples[0]===0 && samples.at(-1)===0);
    const energy=(start:number)=>samples.slice(start,start+4096).reduce((sum,x)=>sum+x*x,0);
    assert.ok(energy(500)>10*energy(rate*.8));
    const period=rate/(440*2**((midi-69)/12));
    const error=(lag:number)=>samples.slice(4000,12000).reduce((sum,x,i)=>sum+(x-samples[4000+i+Math.round(lag)])**2,0);
    assert.ok(error(period)<Math.min(error(period*.98),error(period*1.02)));
  }
});

import {lessonRounds,roundCount} from '../src/course/lesson-rounds.ts';
test('length presets keep complete phrases and lengthen short practice sessions',()=>{
  for(const l of course){
    const count=roundCount(l,'standard');
    assert.equal(roundCount(l,'short'),1);
    assert.equal(roundCount(l,'intensive'),2*count);
    if(!l.id.startsWith('ear')){
      assert.equal(count,Math.max(2,Math.ceil(36/l.steps.length)));
      assert.ok(count*l.steps.length>=36);
    }else assert.equal(count,l.recall?3:4);
    const original=l.steps.slice();
    const rounds=lessonRounds(l,'standard');
    assert.equal(rounds.length,count);
    if(!l.id.startsWith('ear')){
      assert.deepEqual(rounds[0].lesson.steps,l.warmup?.steps??original);
      assert.deepEqual(lessonRounds(l,'short')[0].lesson.steps,original);
    }
    assert.deepEqual(l.steps,original);
    for(const {lesson,quiz} of rounds){
      assert.equal(lesson.steps.length,l.steps.length);
      if(quiz.length){
        assert.deepEqual(lesson.steps,quiz.flatMap(q=>q.steps));
        assert.equal(quiz[0].start,0);
        assert.equal(quiz.length*count,12);
      }else for(const step of lesson.steps)assert.ok(courseTarget(step,board).notes.length,l.id+' '+step);
    }
  }
});

test('new passes change the instructions together with the exercise',()=>{
  const passes=(id:string)=>lessonRounds(course.find(l=>l.id===id)!,'standard').map(r=>r.lesson);
  const strings=passes('start1');
  assert.deepEqual(strings[1].steps,strings[0].steps.slice().reverse());
  assert.notEqual(strings[1].tip,strings[0].tip);
  assert.deepEqual(strings[3],strings[0]);
  assert.deepEqual(passes('chord1')[2].steps,['52','42','Em']);
});
import {listeningHints,listeningPause} from '../src/course/listening.ts';
test('only automatic follow-ups after a chord get the longer listening pause',()=>{
  assert.equal(listeningPause(true,0),0);
  assert.equal(listeningPause(true,1),.45);
  assert.equal(listeningPause(true,4),1.5);
  assert.equal(listeningPause(false,4),0);
});

test('listening hints always leave multiple possible strings or frets',()=>{
  for(const id of ['ear1','ear2']){
    const lesson=course.find(l=>l.id===id)!;
    const tips=lesson.steps.map(step=>{
      const p=courseTarget(step,board).positions[0];
      return listeningHints(id,p.string,p.fret);
    });
    for(const [first,second] of tips){
      assert.ok(first && second);
      assert.ok(tips.filter(([a,b])=>a===first && b===second).length>=2);
    }
  }
  assert.deepEqual(listeningHints('neck4',0,3),[]);
});

import {steelStrings} from '../src/audio/guitar-samples.ts';
import {readFileSync} from 'node:fs';
test('each open string has its own playable steel guitar sample',()=>{
  const bytes=readFileSync('node_modules/@coderline/alphatab/dist/soundfont/default.sf3');
  const samples=steelStrings(Uint8Array.from(bytes).buffer);
  for(const midi of board.openNotes()){
    const sample=samples.find(s=>s.root===midi)!;
    assert.equal(new TextDecoder().decode(sample.encoded.slice(0,4)),'OggS');
    assert.ok(sample.loopStart>0 && sample.loopEnd>sample.loopStart);
  }
});

test('ear training answers describe the playable pitches',()=>{
  const pitch=(step:string)=>courseTarget(step,board).notes[0];
  const options=(n:number)=>drills[n-3].options;
  for(const q of options(9)){
    const [a,b]=q.steps.map(pitch);
    assert.equal(q.answer,a===b?'Same pitch':a<b?'Higher':'Lower');
  }
  for(const q of options(10)){
    const [a,b]=q.steps.map(pitch);
    assert.equal(b-a,q.answer==='Semitone'?1:2);
  }
  for(const q of options(11)){
    const [a,b,c]=q.steps.map(pitch);
    assert.equal(q.answer,(a<b?'Up':'Down')+' · '+(b<c?'up':'down'));
  }
  for(const q of options(12)){
    const notes=courseTarget(q.steps[0],board).notes;
    assert.deepEqual(new Set(notes.map(n=>n%12)),new Set([9,4,q.answer==='A'?1:q.answer==='Asus2'?11:2]));
  }
  for(const q of options(13))assert.equal(q.answer,q.steps.join(' → '));
  for(const q of options(14)){
    const [a,b,c]=q.steps.map(pitch);
    assert.equal(c-a,7);
    assert.equal(b-a,q.answer==='Major'?4:3);
  }
  assert.equal(explainSound([[60],[64],[67]],String),'60 → 64 → 67 · Semitones between notes +4 / +3');
  assert.equal(explainSound([[52,55],[48,52]],String),'Bass notes · 52 → 48');
});

test('the half-step study isolates both semitones before the full G major octave',()=>{
  const pitch=(step:string)=>courseTarget(step,board).notes[0];
  const study=course.find(l=>l.id==='major1')!.steps.map(pitch);
  const octaveStudy=course.find(l=>l.id==='scale4')!.steps.map(pitch);
  assert.deepEqual(study.slice(0,9),[43,47,48,47,48,54,55,54,55]);
  assert.deepEqual(study.slice(9),octaveStudy);
});

test('linked scale positions stay in G major and change strings on the same pitch',()=>{
  for(const id of ['link1','link2','link3','link4']){
    const notes=course.find(l=>l.id===id)!.steps.map(step=>courseTarget(step,board).notes[0]);
    assert.deepEqual(new Set(notes.map(n=>n%12)),new Set([7,9,11,0,2,4,6]));
    assert.equal(notes[0]%12,7);
    assert.equal(notes.at(-1)!%12,7);
    if(id==='link2')assert.equal(notes[0],notes[1]);
    if(id==='link3')assert.deepEqual(notes.slice(0,8),notes.slice(8));
  }
});
