import {get,writable} from 'svelte/store';
import {exerciseUrl,rememberScale} from './scale-history.ts';
import {tr} from '../i18n/i18n.ts';
import {drawPattern} from './pattern.ts';
import { $ } from '../shared/dom.ts';
import {scalePattern,scaleId,scaleTex} from './scales.ts';
import type {Variant} from './scale-grid.ts';

export interface Exercise extends Variant {
  root:number;
  name:string;
  bpm:number;
  goal:number;
  step:number;
}

interface Selection {
  exercise:string;
  tex:string;
  fromGrid:boolean;link:string;
}

const tempos=writable({bpm:50,goal:160,step:5});
export const startBpm=()=>get(tempos).bpm;
export const goalBpm=()=>get(tempos).goal;
export const stepBpm=()=>get(tempos).step;
export const loadExercise=writable<(exercise:Exercise,fromGrid:boolean)=>void>();
export const nextRoot=writable<()=>void>(()=>{});

let pending:Exercise|undefined;
export function recordScaleStart(){
  if(pending)rememberScale(pending);
  pending=undefined;
}

export function mountScales(load:(selection:Selection)=>void){
  document.title=tr('Fretted – Scales');
  document.body.classList.add('scales');
  loadExercise.set(({root,name,octaves,direction,bpm,goal,step,segment,box},fromGrid)=>{
    pending={root,name,octaves,direction,bpm,goal,step,segment,box};
    tempos.set({bpm,goal,step});
    drawPattern($('scalePattern'),scalePattern(root,name,octaves,box),root);
    $<HTMLDetailsElement>('patternPanel').open=true;
    const exercise=scaleId(root,name,octaves,direction,segment,box);
    const tex=scaleTex(root,name,octaves,direction,bpm,segment,box);
    load({exercise,tex,fromGrid,link:exerciseUrl(pending,new URLSearchParams(location.search).get('adaptive')!=='off')});
  });
}
