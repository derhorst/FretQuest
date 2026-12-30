import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readLanguage,tr} from '../player/src/i18n.ts';
import {scales,scaleId} from '../player/src/scales.ts';
import {course} from '../player/src/course.ts';

test('language defaults to English unless German is explicitly saved',()=>{
  for(const value of [null,'','en','fr','de']){
    assert.equal(readLanguage({getItem:()=>value}), value==='de'?'de':'en');
  }
});
test('translations preserve whitespace, names and German source text',()=>{
  assert.equal(tr(' Einstellungen ','en'),' Settings ');
  assert.equal(tr('Einstellungen','de'),'Einstellungen');
  assert.equal(tr('Song 123','en'),'Song 123');
  assert.equal(tr('H','en'),'B');
});
test('every scale and lesson has an English label without changing record keys',()=>{
  for(const name of scales.keys()) assert.notEqual(tr(name,'en'),name);
  assert.equal(scaleId(0,'Dur',1,'both'),'0-Dur-1-both');
  for(const lesson of course){
    assert.notEqual(tr(lesson.tip,'en'),lesson.tip,lesson.id);
  }
});
