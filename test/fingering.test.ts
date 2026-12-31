import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fingering,handPosition} from '../player/src/shared/fingering.ts';
import {Fretboard} from '../src/fretboard.ts';

test('common open chords and barré shapes keep open strings free',()=>{
  const board=new Fretboard();
  for(const [shape,expected] of [['022000','-23---'],['x32010','-32-1-'],['133211','134211'],['xx0232','---132']]){
    const fingers=fingering(board.positionsFromShape(shape));
    assert.equal(Array.from({length:6},(_,s)=>fingers.get(s)??'-').join(''),expected);
  }
});
test('written fingers including thumb are retained and open strings block a barré',()=>{
  const fingers=fingering([{string:0,fret:2,finger:0},{string:1,fret:2,finger:1},{string:2,fret:0},{string:3,fret:2}]);
  assert.equal(fingers.get(0),0);
  assert.equal(fingers.get(1),1);
  assert.equal(fingers.has(2),false);
  assert.equal(fingers.get(3),2);
});
test('high notes use the nearby hand position',()=>{
  const base=handPosition(10,[0,3,8,10,12]);
  assert.equal(fingering([{string:1,fret:10}],base).get(1),3);
});
