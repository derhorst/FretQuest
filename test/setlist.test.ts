import {test} from 'node:test';
import assert from 'node:assert/strict';
import {get} from 'svelte/store';
import {activeSetlist,enterSetlist,advanceSetlist,endSetlist,refreshSelection,tickSession} from '../src/progress/setlist.ts';
import {setlistAction} from '../src/shell/setlist-action.ts';
import {checkedBlock,checklistKey,completeBlock,finishSelection,readChecklist,selectBlock,updateChecklist} from '../src/progress/setlist.ts';
import {dayKey} from '../src/progress/daily-goals.ts';
import {nextBlock,planSeconds,planSteps,readSession,saveSession} from '../src/progress/training.ts';
import {setlistLessons} from '../src/home/setlist-lessons.ts';
import {ordered,lessonLocation} from '../src/course/lesson-map.ts';

const blocks=planSeconds(15).map((seconds,i)=>({
  name:'Step '+i,label:'Lesson '+i,seconds,href:'learn.html?lesson=basics'+i
}));

function fakeStorage(){
  const data=new Map<string,string>();
  return {data,getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,value:string)=>data.set(key,value),removeItem:(key:string)=>data.delete(key)};
}

const plan=(minutes:number)=>planSteps(minutes).map(step=>({
  ...step,name:step.slot,label:step.slot,href:'learn.html?lesson='+step.slot
}));

test('longer plans add lessons and each timed session resumes with its own length',()=>{
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:fakeStorage()});
  try{
    for(const [minutes,count] of [[5,3],[10,4],[15,5],[30,7]]){
      const blocks=plan(minutes);
      assert.equal(blocks.length,count);
      assert.equal(new Set(blocks.map(b=>b.slot)).size,count);
      assert.equal(blocks.reduce((sum,b)=>sum+b.seconds,0),minutes*60);
      const session={blocks,pos:count-2,finished:1,paused:true,left:14};
      saveSession(session);
      assert.deepEqual(readSession(),session);
      const last=nextBlock(readSession()!,true)!;
      assert.equal(last.left,blocks[count-1].seconds);
      assert.equal(nextBlock(last,true),undefined);
      saveSession({...session,pos:count});
      assert.equal(readSession(),undefined);
    }
    // Five-row sessions saved before slots were introduced are still resumable.
    saveSession({blocks,pos:2,finished:1,paused:true,left:30});
    assert.deepEqual(readSession()?.blocks,blocks);
  }finally{Reflect.deleteProperty(globalThis,'sessionStorage');}
});

test('the checklist follows activities across different row positions and keeps hidden checks',()=>{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:fakeStorage()});
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:fakeStorage()});
  try{
    const marked=(minutes:number)=>plan(minutes).filter(b=>checkedBlock(readChecklist(),b.slot,b.seconds)).map(b=>b.slot);
    updateChecklist(readChecklist(),plan(5),true);
    assert.deepEqual(marked(5),['warmup','chords','course']);
    assert.deepEqual(marked(30),['warmup','course']);
    completeBlock(plan(10)[3],3);
    assert.deepEqual(marked(15),['warmup','course','song']);
    const technique=plan(30)[3];
    selectBlock(technique,3);
    finishSelection(technique.href);
    assert.deepEqual(marked(30),['warmup','course','technique','song']);
    updateChecklist(readChecklist(),plan(30),true);
    updateChecklist(readChecklist(),plan(10),false);
    assert.deepEqual(marked(10),[]);
    assert.deepEqual(marked(30),['technique','rhythm','ear']);
  }finally{
    Reflect.deleteProperty(globalThis,'localStorage');
    Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});

test('recommendations avoid duplicate lessons and stay within the current level for technique and rhythm',()=>{
  for(const [i,next] of ordered.entries()){
    const progress=Object.fromEntries(ordered.slice(0,i).map(l=>[l.id,1]));
    for(const due of [next,ordered[i-1]]){
      const {warmup,ear,rhythm,technique}=setlistLessons(next,progress,due);
      const ids=[warmup,next,ear,rhythm,technique].map(l=>l.id);
      assert.equal(new Set(ids).size,ids.length,ids.join(','));
      for(const extra of [rhythm,technique])assert.ok(lessonLocation(extra).level<=lessonLocation(next).level);
    }
  }
});

test('setlist checks persist independently of measured time, XP and the next day',()=>{
  const local=fakeStorage();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local});
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:fakeStorage()});
  try {
    assert.equal(readChecklist().filter(Boolean).length,0);
    updateChecklist(readChecklist(),blocks,true,2);
    assert.deepEqual(readChecklist(),[null,null,blocks[2],null,null]);
    const changes=blocks.map(b=>({...b,label:'Another suggestion'}));
    updateChecklist(readChecklist(),changes,true);
    assert.equal(readChecklist().filter(Boolean).length,5);
    assert.deepEqual(readChecklist()[2],blocks[2]);
    updateChecklist(readChecklist(),blocks,false,3);
    assert.equal(readChecklist().filter(Boolean).length,4);
    assert.equal(readChecklist(dayKey(new Date(),1)).filter(Boolean).length,0);
    updateChecklist(readChecklist(),blocks,false);
    assert.equal(readChecklist().filter(Boolean).length,0);
    // Launching a row is not completion. An unrelated finish must not earn its check.
    selectBlock(blocks[0],0);
    finishSelection(blocks[1].href);
    assert.equal(readChecklist().filter(Boolean).length,0);
    finishSelection(blocks[0].href);
    completeBlock(blocks[2],2);
    assert.deepEqual(readChecklist(),[blocks[0],null,blocks[2],null,null]);
    assert.deepEqual([...local.data.keys()],[checklistKey]);
    local.setItem(checklistKey,'{broken');
    assert.equal(readChecklist().filter(Boolean).length,0);
    completeBlock({...blocks[1],href:'https://example.invalid'},1);
    assert.equal(readChecklist().filter(Boolean).length,0);
  } finally {
    Reflect.deleteProperty(globalThis,'localStorage');
    Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});

function withSetlist(run:(navigation:{href:string})=>void){
  const navigation={href:'',assign(url:string){this.href=url;}};
  for(const [key,value] of Object.entries({localStorage:fakeStorage(),sessionStorage:fakeStorage(),location:navigation})){
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  try{run(navigation);}
  finally{
    endSetlist();
    for(const key of ['localStorage','sessionStorage','location'])Reflect.deleteProperty(globalThis,key);
  }
}

test('a single ear test keeps its return destination after scoring and does not take over a saved timer',()=>{
  withSetlist(nav=>{
    const blocks=plan(15);
    const ear=blocks[3];
    ear.href='ear.html?lesson=ear1';
    const session={blocks,pos:3,finished:2,left:50,paused:true};
    saveSession(session);
    selectBlock(ear,3);
    enterSetlist(ear.href);
    finishSelection(ear.href);
    assert.deepEqual(get(activeSetlist),{block:ear});
    assert.deepEqual(readChecklist()[3],ear);
    assert.equal(nav.href,'');
    advanceSetlist();
    assert.equal(nav.href,'./#setlist');
    assert.deepEqual(readSession(),session);
    enterSetlist('ear.html?lesson=ear2');
    assert.equal(get(activeSetlist),undefined);
  });
});

test('individual items skip checked rows, wrap once and keep a saved timer separate',()=>{
  withSetlist(nav=>{
    const blocks=plan(15);
    blocks[1].href='chords.html?rounds=Em%2CAm%7CC%2CG%7CD%2CA';
    blocks[3].href='ear.html?lesson=ear1';
    blocks[4].href='practice.html?starter=grace&part=melody';
    const paused={blocks,pos:1,finished:1,left:120,paused:true};
    saveSession(paused);
    for(const i of [0,4])completeBlock(blocks[i],i);
    selectBlock(blocks[3],3,blocks);
    for(const [from,to] of [[3,1],[1,2],[2,-1]]){
      enterSetlist(blocks[from].href);
      assert.equal(get(activeSetlist)?.session,undefined);
      finishSelection(blocks[from].href);
      const action=get(setlistAction)!;
      assert.equal(action.offerReturn,to>=0);
      if(to>=0)assert.ok(action.detail.endsWith(blocks[to].label));
      else assert.match(action.detail,/Setlist complete/);
      advanceSetlist();
      assert.equal(nav.href,blocks[to]?.href??'./#setlist');
      assert.deepEqual(readSession(),paused);
    }
    assert.equal(readChecklist().filter(Boolean).length,5);
  });
});

test('a single item uses the original plan length and picks up checks changed in another tab',()=>{
  withSetlist(nav=>{
    const blocks=plan(30);
    completeBlock(plan(5)[1],1);
    selectBlock(blocks[0],0,blocks);
    enterSetlist(blocks[0].href);
    finishSelection(blocks[0].href);
    const unsubscribe=setlistAction.subscribe(()=>{});
    try {
      assert.ok(get(setlistAction)?.detail.endsWith('chords'));
      for(const i of [1,2,3])completeBlock(blocks[i],i);
      refreshSelection();
      assert.ok(get(setlistAction)?.detail.endsWith('rhythm'));
      advanceSetlist();
      assert.equal(nav.href,blocks[4].href);
      assert.equal(readSession(),undefined);
    } finally {unsubscribe();}
  });
});

test('a stored setlist cannot lead away from a practice page',()=>{
  withSetlist(nav=>{
    const blocks=plan(5);
    blocks[1].href='https://example.invalid';
    selectBlock(blocks[0],0,blocks);
    enterSetlist(blocks[0].href);
    assert.equal(get(setlistAction),undefined);
    advanceSetlist();
    assert.equal(nav.href,'');
  });
});

test('timer expiry and early finishes wait for confirmation and only count once',()=>{
  withSetlist(nav=>{
    const blocks=plan(15);
    const ear=blocks[3],song=blocks[4];
    ear.href='ear.html?lesson=ear1';
    song.href='practice.html?starter=grace&part=melody';
    saveSession({blocks,pos:3,finished:3,left:1,paused:false});
    enterSetlist(ear.href);
    tickSession();
    assert.deepEqual(readChecklist()[3],ear);
    assert.equal(readSession()?.left,0);
    // Restoring an expired timer must not skip the next exercise.
    enterSetlist(ear.href);
    finishSelection(ear.href);
    tickSession();
    assert.equal(nav.href,'');
    assert.equal(readSession()?.pos,3);
    advanceSetlist();
    assert.equal(nav.href,song.href);
    tickSession();
    assert.deepEqual(readSession(),{blocks,pos:4,finished:4,left:song.seconds,paused:false});
    enterSetlist(song.href);
    finishSelection(ear.href);
    assert.equal(readChecklist()[4],null);
    finishSelection(song.href);
    finishSelection(song.href);
    for(let i=0;i<song.seconds;i++)tickSession();
    assert.equal(localStorage.getItem('fq.sessions'),'1');
    assert.equal(nav.href,song.href);
    advanceSetlist();
    assert.equal(nav.href,'./#setlist');
    assert.equal(readSession(),undefined);
  });
});

test('skipping a paused setlist item leaves its check empty',()=>{
  withSetlist(nav=>{
    const blocks=plan(5);
    saveSession({blocks,pos:0,finished:0,left:1,paused:true});
    enterSetlist(blocks[0].href);
    tickSession();
    assert.equal(readSession()?.left,1);
    advanceSetlist();
    assert.equal(nav.href,blocks[1].href);
    assert.equal(readSession()?.finished,0);
    assert.equal(readChecklist()[0],null);
  });
});
