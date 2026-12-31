import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planSeconds,nextBlock,type Session} from '../player/src/progress/training.ts';
import {Round,hardest,chordPairs,parsePairs,readChanges} from '../player/src/drills/chord-round.ts';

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

test('each planned minute uses a different pair and the total duration stays unchanged',()=>{
  assert.deepEqual(chordPairs([],3),[['Em','Am'],['C','G'],['D','A']]);
  for(const length of [5,10,15,30]){
    const seconds=planSeconds(length)[1];
    const pairs=chordPairs([],seconds/60);
    assert.equal(pairs.length*60,seconds);
    assert.equal(new Set(pairs.map(p=>[...p].sort().join(','))).size,pairs.length);
    assert.deepEqual(parsePairs(pairs.map(p=>p.join(',')).join('|')),pairs);
  }
  assert.deepEqual(parsePairs('C,C|D,G'),[]);
  assert.deepEqual(parsePairs('C,Z'),[]);
  assert.deepEqual(parsePairs(null),[]);
});

test('the most difficult direction wins, reverse pairs and invalid shapes are skipped',()=>{
  const changes=readChanges(JSON.stringify([
    {from:'D',to:'G',errors:2,hits:1},
    {from:'G',to:'D',errors:7,hits:3},
    {from:'D',to:'A',errors:4,hits:3},
    {from:'X',to:'A',errors:12,hits:0},
    {from:'Dm',to:'F',errors:0,hits:3}
  ]));
  assert.deepEqual(chordPairs(changes,3),[['G','D'],['D','A'],['Em','Am']]);
  assert.deepEqual(readChanges('{'),[]);
});

test('a set of chord rounds counts as one block and hands off to the full course timer',()=>{
  const blocks=planSeconds(15).map(seconds=>({name:'',label:'',href:'',seconds}));
  const session:Session={blocks,pos:1,finished:1,paused:false,left:60};
  assert.deepEqual(nextBlock(session,true),{...session,pos:2,left:240,finished:2});
  assert.equal(nextBlock(session,false)?.finished,1);
  assert.equal(nextBlock({...session,pos:4},true),undefined);
});
