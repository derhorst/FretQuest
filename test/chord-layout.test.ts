import {test} from 'node:test';
import assert from 'node:assert/strict';
import type * as AlphaTab from '@coderline/alphatab';
import {chordLabels} from '../src/playback/practice-notation.ts';

// Use the same alphaTab entry point as the player, including the layout adapter.
const at:typeof AlphaTab=await import(new URL('../pages-dist/dist/notation/alphaTab.mjs',import.meta.url).href);

function renderChords(prefix:string){
  const settings=new at.Settings();
  settings.core.engine='svg';
  settings.core.enableLazyLoading=false;
  settings.display.staveProfile=at.StaveProfile.Tab;
  settings.display.lastSystemFillThreshold=0;
  settings.fillFromJson({display:chordLabels(at)});
  const score=at.importer.ScoreLoader.loadAlphaTex(
    '\\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2) '+Array(8).fill('0.6.8').join(' ')+' | 0.6.1',settings);
  const staff=score.tracks[0].staves[0];
  const beats=staff.bars.flatMap(bar=>bar.voices[0].beats);
  for(const [i,beat] of beats.entries()){
    const chord=new at.model.Chord();
    chord.name=i===0?'Em/B':'A7sus4/C#';
    chord.showDiagram=chord.showFingering=false;
    staff.addChord(prefix+i,chord);
    beat.chordId=prefix+i;
  }
  const renderer=new at.rendering.ScoreRenderer(settings);
  const labels:{name:string;y:number}[]=[];
  renderer.partialRenderFinished.on(part=>{
    for(const match of String(part.renderResult).matchAll(/<text [^>]*y="([^"]+)"[^>]*>(Em\/B|A7sus4\/C#)<\/text>/g)){
      labels.push({name:match[2],y:Number(match[1])});
    }
  });
  renderer.width=400;
  renderer.renderScore(score,[0]);
  return {renderer,beats,labels};
}

test('crowded chord changes stack, repeat at bar lines and return to one row when resized',()=>{
  const {renderer,beats,labels}=renderChords('song:');
  const expected=['Em/B','A7sus4/C#','A7sus4/C#'];
  assert.deepEqual(labels.map(l=>l.name),expected);
  assert.ok(Math.abs(labels[0].y-labels[1].y)>17);
  labels.length=0;
  renderer.width=1200;
  renderer.resizeRender();
  assert.deepEqual(labels.map(l=>l.name),expected);
  assert.equal(labels[0].y,labels[1].y);
  assert.deepEqual(beats.map(b=>b.chord?.name),['Em/B',...Array(8).fill('A7sus4/C#')]);
});

test('guided lessons retain each repeated chord cue',()=>{
  const {labels,beats}=renderChords('lesson:');
  assert.deepEqual(labels.map(l=>l.name),beats.map(b=>b.chord?.name));
});
