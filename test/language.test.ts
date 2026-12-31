import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readLanguage,tr} from '../player/src/i18n/i18n.ts';
import {scales,scaleId} from '../player/src/scales/scales.ts';
import {grades} from '../player/src/course/lesson-map.ts';
import {variations} from '../player/src/course/course-studies.ts';
import {course} from '../player/src/course/course.ts';

test('language defaults to English unless German is explicitly saved',()=>{
  for(const value of [null,'','en','fr','de']){
    assert.equal(readLanguage({getItem:()=>value}), value==='de'?'de':'en');
  }
});
test('translations preserve whitespace, names and German translations',()=>{
  assert.equal(tr(' Settings ','de'),' Einstellungen ');
  assert.equal(tr('Settings','de'),'Einstellungen');
  assert.equal(tr('Song 123','en'),'Song 123');
  assert.equal(tr('B','de'),'H');
});
test('every scale and lesson has a German translation without changing record keys',()=>{
  for(const name of scales.keys()) assert.notEqual(tr(name,'de'),name);
  assert.equal(scaleId(0,'Major',1,'both'),'0-Dur-1-both');
  for(const lesson of course){
    assert.notEqual(tr(lesson.tip,'de'),lesson.tip,lesson.id);
  }
});
test('module instructions and alternate passes have German translations',()=>{
  for(const g of grades){
    for(const text of [g.goal,...g.units.flatMap(u=>[u.why,u.check,...Object.values(u.objectives)])])assert.notEqual(tr(text,'de'),text);
  }
  for(const {tip} of Object.values(variations).flat())assert.notEqual(tr(tip,'de'),tip);
});
