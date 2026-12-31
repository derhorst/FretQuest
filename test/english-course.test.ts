import {test} from 'node:test';
import assert from 'node:assert/strict';

test('English browser loads the course and can still use the stored major scale key',async()=>{
  Object.defineProperty(globalThis,'document',{configurable:true,value:{}});
  try {
    const {course}=await import('../player/src/course/course.ts');
    const {scales,scaleTex}=await import('../player/src/scales/scales.ts');
    assert.equal(course[0].title,'Your six strings');
    assert.ok(course.find(l=>l.id==='major1')?.steps.length);
    assert.ok(scales.has('Major'));
    assert.match(scaleTex(0,'Major',1,'both',60),/C · Major/);
  } finally {
    Reflect.deleteProperty(globalThis,'document');
  }
});
