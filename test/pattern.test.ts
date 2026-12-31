import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pattern} from '../player/src/scales/pattern.ts';
import {scales,scalePattern} from '../player/src/scales/scales.ts';
import {course} from '../player/src/course/course.ts';

test('patterns preserve the root in every octave for all keys and scales',()=>{
  for(const name of scales.keys())for(let root=0;root<12;root++)for(const octaves of [1,2]){
    const {cells,root:key}=pattern(scalePattern(root,name,octaves));
    assert.equal(key,root);
    assert.equal(cells.filter(c=>c.used&&c.root).length,octaves+1);
    assert.equal(cells.filter(c=>c.used).length,scales.get(name)!.length*octaves+1);
  }
});
test('mixed and repeated lessons show each position once',()=>{
  const {cells,root}=pattern(course.find(l=>l.id==='bridge1')!.steps);
  assert.equal(root,0);
  assert.equal(cells.filter(c=>c.used).length,8);
  assert.equal(cells.filter(c=>c.root&&c.used).length,2);
});

test('finger numbers cover every scale position and leave open strings unfretted',()=>{
  for(const name of scales.keys())for(let root=0;root<12;root++)for(const octaves of [1,2]){
    for(const c of pattern(scalePattern(root,name,octaves)).cells){
      if(c.inScale)assert.ok(c.fret===0 ? c.finger===0 : [1,2,3,4].includes(c.finger));
    }
  }
  const {cells}=pattern(course.find(l=>l.id==='scale2')!.steps);
  assert.deepEqual(cells.filter(c=>c.used && c.string===5).map(c=>c.finger),[1,4]);
  assert.deepEqual(cells.filter(c=>c.used && c.string===3).map(c=>c.finger),[1,3]);
});
