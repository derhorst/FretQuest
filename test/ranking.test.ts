import { test } from 'node:test';
import assert from 'node:assert/strict';
import { points, Ranking, rankingKey } from '../player/src/playback/ranking.ts';

const stats = { onTime: 1, early: 1, late: 1, wrong: 1, missed: 1, extra: 1 };
test('points reward accuracy and never go negative', () => {
  assert.equal(points(stats), 175);
  assert.equal(points({...stats, extra: 20}), 0);
});

test('scores are isolated by arrangement, track, speed and source', () => {
  const key = (track = 0, speed = 1, synth = false, midi = 40) =>
    rankingKey('Test', track, speed, synth, [{ tick: 0, notes: [midi] }]);
  assert.equal(new Set([key(), key(1), key(0,.5), key(0,1,true), key(0,1,false,42)]).size, 5);
});

test('only completed runs enter the persistent top ten once', () => {
  const store = new Map<string,string>();
  Object.defineProperty(globalThis, 'localStorage', {value: {
    getItem: (key:string) => store.get(key), setItem: (key:string, value:string) => store.set(key,value)
  }});
  const board = new Ranking();
  board.select('test');
  board.begin();
  board.abort();
  board.finish(stats,5);
  board.begin();
  board.finish(stats,6);
  assert.equal(store.size,0);
  for(let extra=11;extra>=0;extra--) {
    board.begin();
    board.finish({...stats,extra},5);
    board.finish(stats,5);
  }
  const next = new Ranking();
  next.select('test');
  assert.deepEqual(next.entries.map(e=>e.points),[200,175,150,125,100,75,50,25,0,0]);
});
