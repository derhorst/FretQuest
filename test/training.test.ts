import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {schedule,dueLesson,skillFor,roundPace,recoverySteps,planSeconds} from '../player/src/progress/training.ts';
import {combine,exchange} from '../player/src/progress/progress-sync.ts';
import {grades,levelCheck} from '../player/src/course/lesson-map.ts';
import {lessonScore} from '../player/src/course/lesson-score.ts';
import {Fretboard} from 'fretted';
import {SongClock} from '../player/src/playback/clock.ts';
import {sections,toughest,nextRate,upcomingIndex} from '../player/src/playback/sections.ts';
import {Contour,signalReport,moves,type Move} from '../player/src/course/technique.ts';
import {WaitModePractice,TempoModePractice,type Frame,type PracticeMatcher} from '../src/index.ts';

test('daily blocks add up, spaced reviews cross the year and do not compound on the same day',()=>{
  for(const n of [5,10,15,30])assert.equal(planSeconds(n).reduce((a,b)=>a+b),n*60);
  assert.deepEqual(planSeconds(15),[120,180,240,120,240]);
  const now=new Date(2026,11,31);
  const a=schedule(undefined,2,now);
  const b=schedule(undefined,0,now);
  assert.equal(dueLesson({a,b},'2026-12-31'),undefined);
  assert.equal(dueLesson({a,b},'2027-01-01'),'a');
  assert.equal(schedule(b,0,now).interval,2);
  assert.equal(schedule(b,0,new Date(2027,0,2)).interval,4);
  assert.equal(schedule(b,1,new Date(2027,0,2)).interval,1);
});
test('adaptive rounds keep the transition and protect the tempo limits',()=>{
  assert.equal(roundPace(80,2,0),70);
  assert.equal(roundPace(35,3,0),35);
  assert.equal(roundPace(120,0,2),120);
  assert.deepEqual(recoverySteps(['G','C','D','Em'],3),['D','Em','D','Em','D','Em']);
  assert.equal(skillFor('practice.html?scales&exercise=x'),'speed');
  assert.equal(skillFor('learn.html?lesson=chord2'),'chords');
  assert.equal(skillFor('ear.html#rhythm'),'rhythm');
  assert.equal(skillFor('learn.html?lesson=ear8'),'ear');
  assert.equal(skillFor('frets.html?range=1-5'),'neck');
});
test('heat map keeps repeat occurrences separate and raises tempo only after two clean passes',()=>{
  const targets=[0,0,1,1,2,3,0,1].map((index,time)=>({time,notes:time===3?[]:[60],data:{voice:{bar:{index}}}}));
  const bars=sections(targets,8);
  assert.deepEqual(bars.map(b=>b.number),[1,2,3,4,1,2]);
  assert.deepEqual(bars[1].indices,[2]);
  assert.equal(bars[1].end,4);
  bars[0].errors=5;bars[0].hits=50;bars[2].errors=1;bars[3].errors=2;bars[4].errors=3;
  assert.deepEqual(toughest(bars).map(b=>b.start),[6,5,4]);
  const speeds=[1,.5,.75,.6,.85];
  assert.equal(nextRate(0,0,speeds),.6);
  assert.equal(nextRate(.6,1,speeds),.6);
  assert.equal(nextRate(.6,2,speeds),.75);
  assert.equal(nextRate(1,2,speeds),1);
  assert.equal(nextRate(0,0,[.5,1]),.5);
});
test('slow MIDI loops stay on the selected bar and wrap the cue at the end',()=>{
  const clock=new SongClock();
  clock.speed=.6;
  assert.equal(clock.toMidi(21),35000);
  assert.equal(clock.fromMidi(35000),21);
  clock.update(clock.fromMidi(35000),4);
  assert.ok(Math.abs(clock.songAt(5)!-21.6)<1e-9);
  const targets=[18,21,22,23,24].map(time=>({notes:time===22?[]:[60],time}));
  const loop={a:20.8,b:24};
  assert.equal(upcomingIndex(targets,20.8,loop),1);
  assert.equal(upcomingIndex(targets,21.5,loop),3);
  assert.equal(upcomingIndex(targets,23.5,loop),1);
  assert.equal(upcomingIndex(targets,23.5,{}),4);
  assert.equal(upcomingIndex(targets,25,{}),-1);
});
test('signal check identifies a weak input, high RMS and a noisy room',()=>{
  assert.equal(signalReport([-80],[-62]).quality,'low');
  assert.equal(signalReport([-48],[-2]).quality,'hot');
  assert.equal(signalReport([-36],[-28]).quality,'noise');
  assert.equal(signalReport([-62],[-24]).threshold,-52);
});
test('techniques require stable pitches and continuous slides or bends',()=>{
  for(const move of Object.keys(moves) as Move[]){
    const [a,b]=moves[move];
    function gesture(ramp:boolean){
      const judge=new Contour();
      const seq=[a,a,a,a,...(ramp?Array.from({length:10},(_,i)=>a+(b-a)*i/10):[]),b,b,b,b];
      return seq.map((m,i)=>judge.process({time:i*.016,silent:false,polyphonic:false,pitch:{
        midi:Math.round(m),cents:100*(m-Math.round(m)),name:'',positions:[],clarity:.98,frequency:440
      }},move));
    }
    const gradual=move==='slide'||move==='bend';
    assert.ok(gesture(gradual).includes('hit'),move);
    if(gradual)assert.ok(!gesture(false).includes('hit'));
  }
});
test('unranked unclear attacks are neutral and a clear wrong note still counts',()=>{
  const matcher:PracticeMatcher={match:()=>({hit:false,notes:[{midi:60,present:false}]}) as ReturnType<PracticeMatcher['match']>};
  const frame=(time:number,onset=false,midi=0)=>({time,onset,notes:[],pitch:midi?{midi,clarity:1}:null}) as unknown as Frame;
  let unclear=0;
  const wait=new WaitModePractice(matcher,[{notes:[60]}],{onUnclear:()=>unclear++});
  wait.process(frame(0,true));wait.process(frame(1));
  assert.equal(unclear,1);assert.equal(wait.misses,0);assert.equal(wait.index,0);
  wait.process(frame(2,true,61));
  for(let i=1;i<=8;i++)wait.process(frame(2+i*.04,false,61));
  assert.equal(wait.misses,1);
  for(const free of [false,true]){
    const tempo=new TempoModePractice(matcher,[{time:1,notes:[60]}],{neutralIfUnclear:()=>free});
    tempo.process(frame(1,true),1);tempo.end();
    assert.equal(tempo.stats.wrong,free?0:1);
    assert.equal(tempo.stats.missed,0);
  }
});
test('sync merges achievements and personal bests without replacing private preferences or doubling attempts',()=>{
  const prefix='guitar-detect.learn.v1.start1',tempo='guitar-detect.scale-best.v1.C';
  const day='fq.day.2026-12-31';
  const data={ [prefix]:'5',[tempo]:'80',[day]:'{"hits":31,"errors":2}' };
  const remote={ [prefix]:'3',[tempo]:'75',[day]:'{"hits":20,"errors":3}', 'fq.preferences':'{}','fq.resume':'{}','fq.badge.1':'true' };
  const result=combine(data,remote);
  assert.equal(result[prefix],'7');
  assert.equal(result[tempo],'80');
  assert.equal(result['fq.preferences'],undefined);
  assert.equal(result['fq.resume'],undefined);
  assert.equal(JSON.parse(result[day]).hits,31);
  assert.equal(JSON.parse(result[day]).errors,3);
  assert.deepEqual(combine(result,remote),result);
  assert.throws(()=>combine(data,{foreign:true}));
});
test('each boss adds two playable opening bars without changing the regular lesson',()=>{
  const board=new Fretboard();
  for(const [i,grade] of grades.entries()){
    const last=grade.exam[2],original=[...last.steps];
    const boss=levelCheck(i+1)[2];
    const intro=last.rhythm==='halves'||last.id==='final1'?4:8;
    assert.equal(boss.steps.length,original.length+intro);
    assert.deepEqual(boss.steps.slice(intro),original);
    assert.deepEqual(last.steps,original);
    assert.equal(lessonScore(boss,board)?.labels.length,boss.steps.length);
  }
});
test('sync keeps repeat occurrences and separate days while filtering input profiles',()=>{
  const id='fq.bars.test.0';
  const a={[id]:'[[1,8,2,75],[1,1,1,60]]','fq.day.2026-01-02':'{"hits":21}'};
  const b={[id]:'[[1,7,3,85],[1,2,0,50]]','fq.day.2026-01-03':'{"hits":25}','fq.inputs':'[]'};
  const result=combine(a,b);
  assert.equal(result[id],'[[1,8,3,85],[1,2,1,60]]');
  assert.equal(result['fq.dailyXP'],'20');
  assert.equal(result['fq.inputs'],undefined);
  assert.equal(combine(result,{[id]:'[[1,1,1,75]]'})[id],result[id]);
  assert.throws(()=>combine(a,{[id]:'[[0,0,0,0]]'}));
});
test('WebDAV uses conditional writes and only applies progress after a successful PUT',async t=>{
  const storage:Record<string,string>={'fq.inputs':'private','fq.sessions':'3'};
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const local=Object.defineProperties(storage,{
    length:{get:()=>Object.keys(storage).length},key:{value:(i:number)=>Object.keys(storage)[i]},
    getItem:{value:(key:string)=>storage[key]},setItem:{value:(key:string,value:string)=>storage[key]=value}
  });
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local});
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else Reflect.deleteProperty(globalThis,'localStorage');
  });
  let fresh=false,conflict=true;
  const remote={format:'FretQuest-1',data:{'fq.badge.1':'true'}};
  const calls=t.mock.method(globalThis,'fetch',async (_url:URL,options:RequestInit)=>{
    assert.equal(options.redirect,'error');
    if(options.method!=='PUT')return fresh?new Response(null,{status:404}):Response.json(remote,{headers:{ETag:'"v1"'}});
    const h=new Headers(options.headers);
    assert.equal(h.get(fresh?'If-None-Match':'If-Match'),fresh?'*':'"v1"');
    const {format,data}=JSON.parse(String(options.body));
    assert.equal(format,fresh?'Fretted-1':remote.format);
    assert.equal(data['fq.sessions'],'3');
    assert.equal(data['fq.inputs'],undefined);
    assert.equal(data['fq.badge.1'],'true');
    return new Response(null,{status:conflict?412:204});
  });
  const url='https://storage.invalid/progress.json';
  await assert.rejects(exchange('http://storage.invalid/progress.json','',''),/url/);
  assert.equal(calls.mock.callCount(),0);
  await assert.rejects(exchange(url,'',''),/412/);
  assert.equal(storage['fq.badge.1'],undefined);
  conflict=false;
  await exchange(url,'','');
  assert.equal(storage['fq.badge.1'],'true');
  fresh=true;
  await exchange(url,'','');
  assert.equal(calls.mock.callCount(),6);
});
test('offline manifest has all entry points and worker modules inside the player scope',()=>{
  const source=readFileSync('player/dist/offline-list.js','utf8');
  const files:string[]=JSON.parse(source.slice(source.indexOf('=')+1,source.lastIndexOf(';'))).files;
  for(const name of ['progress.html','index.html','practice.html','learn.html','ear.html','chords.html','songs.html','frets.html','scales.html','dist/sync-worker.js','dist/spectrum.wasm','dist/assets/studio.webp','dist/assets/dm-sans.woff2','dist/assets/newsreader.woff2','dist/notation/alphaTab.worker.mjs','dist/notation/alphaTab.worklet.mjs'])assert.ok(files.includes('./'+name),name);
  for(const path of files){
    assert.ok(!path.includes('test-audio'));
    assert.ok(existsSync(resolve('player',path)),path);
  }
});
