import {test} from 'node:test';
import assert from 'node:assert/strict';
import {create,meters,units,renderArrangement,type Hit} from '../src/studio/arrangement.ts';
import {targetsFor} from '../src/notation/score.ts';
import {adjacent,setFret,steps} from '../src/studio/steps.ts';

test('navigation crosses bars and linked sections in both directions without editing the score',()=>{
  const a=create();
  a.order.push(0);
  a.parts[0].bars.push([]);
  setFret(a.parts[0].bars[0],29,5,'12');
  const snapshot=structuredClone(a);
  const position=(part:number,bar:number,at:number)=>({part,bar,at});
  const route=[position(0,0,24),position(0,0,29),position(0,1,0)];
  assert.deepEqual(adjacent(a,route[0],8,1),route[1]);
  assert.deepEqual(adjacent(a,route[1],8,1),route[2]);
  assert.deepEqual(adjacent(a,route[2],8,-1),route[1]);
  assert.deepEqual(adjacent(a,position(0,1,24),8,1),position(1,0,0));
  assert.deepEqual(adjacent(a,position(1,0,0),8,-1),position(0,1,24));
  assert.equal(adjacent(a,position(1,1,24),8,1),undefined);
  assert.equal(adjacent(a,position(0,0,0),8,-1),undefined);
  assert.deepEqual(a,snapshot);
});

test('each step fits the selected meter and includes notes between grid lines',()=>{
  for(const meter of meters)for(const step of [1,2,4,8]){
    const size=units(meter);
    const notes:Hit[]=[];
    setFret(notes,size-1,4,'0');
    const ticks=steps(notes,size,step);
    assert.deepEqual(ticks,[...new Set(ticks)].sort((a,b)=>a-b));
    assert.equal(ticks[0],0);
    assert.equal(ticks.at(-1),size-1);
    assert.equal(ticks.filter(t=>!(t%step)).length,Math.ceil(size/step));
  }
});

test('tab entry preserves simultaneous strings, open notes and the timing of the next note',()=>{
  const doc=create(),bar=doc.parts[0].bars[0];
  setFret(bar,8,1,'0');
  setFret(bar,0,5,'1');
  setFret(bar,0,5,'12');
  setFret(bar,0,4,'3');
  assert.deepEqual(bar[0].frets,[-1,-1,-1,-1,3,12]);
  for(const invalid of ['-2','25','3.5','x'])assert.equal(setFret(bar,0,4,invalid),false);
  assert.deepEqual(targetsFor(renderArrangement(doc),0).map(t=>[t.tick,...t.notes]),[[0,62,76],[960,45]]);
  setFret(bar,0,4,'');
  assert.equal(bar[0].frets[5],12);
  setFret(bar,0,5,'');
  assert.equal(bar.length,1);
  assert.equal(bar[0].at,8);
});
