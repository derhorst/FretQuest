import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fretboard } from '../src/engine/fretboard.ts';
import { makeDeck,reward,secondsLeft } from '../src/drills/fret-quiz.ts';

test('single note drills cover every string before recycling and require the proper octave',()=>{
  const deck=makeDeck(new Fretboard().openNotes(),1,12,'0');
  assert.equal(deck.length,10);
  assert.equal(new Set(deck.slice(0,6).map(t=>t.string)).size,6);
  assert.ok(deck.every(t=>t.midi%12===0));
  assert.deepEqual(deck.find(t=>t.string===1),{string:1,fret:3,midi:48});
  assert.deepEqual(deck.find(t=>t.string===5),{string:5,fret:8,midi:72});
});
test('all supported tunings give playable natural notes in the selected window',()=>{
  for(const tuning of ['standard','dropD','halfStepDown','dadgad','openG'] as const){
    const open=new Fretboard({tuning}).openNotes();
    for(const low of [1,6,13]){
      const deck=makeDeck(open,low,low+4,'natural');
      assert.equal(new Set(deck).size,10);
      for(const spot of deck){
        assert.ok(spot.fret>=low && spot.fret<=low+4);
        assert.equal(spot.midi,open[spot.string]+spot.fret);
        assert.ok([0,2,4,5,7,9,11].includes(spot.midi%12));
      }
    }
  }
});
test('wrong guesses and hints reduce points without negative scores',()=>{
  assert.equal(reward(0,false),100);
  assert.equal(reward(1,false),75);
  assert.equal(reward(7,false),0);
  assert.equal(reward(0,true),0);
});

test('minute stays ready before start and ends exactly at the deadline',()=>{
  assert.equal(secondsLeft(undefined,90000),60);
  assert.equal(secondsLeft(3000,4000),59);
  assert.equal(secondsLeft(3000,62999),1);
  assert.equal(secondsLeft(3000,63000),0);
  assert.equal(secondsLeft(3000,90000),0);
});
test('new batch avoids the last string of the previous batch',()=>{
  const open=new Fretboard().openNotes();
  const last=makeDeck(open,1,5,'natural').at(-1)!;
  assert.notEqual(makeDeck(open,1,5,'natural',last)[0].string,last.string);
});
