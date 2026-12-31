import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checklistKey,completeBlock,finishSelection,readChecklist,selectBlock,updateChecklist} from '../player/src/progress/setlist.ts';
import {dayKey} from '../player/src/progress/daily-goals.ts';
import {planSeconds} from '../player/src/progress/training.ts';

const blocks=planSeconds(15).map((seconds,i)=>({
  name:'Step '+i,label:'Lesson '+i,seconds,href:'learn.html?lesson=basics'+i
}));

function fakeStorage(){
  const data=new Map<string,string>();
  return {data,getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,value:string)=>data.set(key,value),removeItem:(key:string)=>data.delete(key)};
}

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
