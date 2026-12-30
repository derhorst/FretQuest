import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Round,hardest} from '../player/src/chord-round.ts';

test('first grip starts the timer, last millisecond counts, deadline does not',()=>{
  const r=new Round(true);
  assert.equal(r.seconds(120000),60);
  assert.equal(r.hit(120000,1)?.gain,0);
  assert.equal(r.hit(179999,1)?.gain,100);
  assert.equal(r.hit(180000,1),undefined);
  assert.equal(r.score,100);
  assert.equal(r.seconds(181000),0);
});
test('four clean changes raise tempo, misses reset progress without double counting',()=>{
  const r=new Round(true);
  for(let i=0;i<4;i++)r.hit(i*1000,1);
  assert.equal(r.bpm,45);
  r.miss();
  assert.equal(r.hit(5000,2)?.gain,75);
  assert.equal(r.errors,1);
  for(let i=0;i<4;i++)r.hit(6000+i*1000,1);
  assert.equal(r.bpm,50);
  assert.equal(r.hit(10000,3)?.extra,2);
  assert.equal(r.streak,0);
  assert.equal(r.errors,3);
});
test('endless round continues and tempo is bounded',()=>{
  const r=new Round(false);
  for(let i=0;i<200;i++)r.hit(i*1000,1);
  assert.equal(r.bpm,150);
  assert.equal(r.seconds(200000),200);
  assert.equal(r.expired(200000),false);
});
test('review prioritises direction with most errors',()=>{
  const easy={from:'C',to:'Em',errors:0,hits:5};
  const hard={from:'Em',to:'C',errors:4,hits:3};
  assert.deepEqual(hardest([easy,hard]),[hard,easy]);
});
