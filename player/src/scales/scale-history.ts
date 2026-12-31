import {positionsFor,scalePattern,roots,scales,scaleId} from './scales.ts';
import type {Exercise} from './scale-panel.ts';

const key='fretted.scales.recent.v1';
export const essentials:Exercise[]=[
  {root:0,name:'Major'}, {root:7,name:'Major'},
  {root:9,name:'Natural minor'}, {root:9,name:'Minor pentatonic'},
  {root:4,name:'Minor pentatonic'}, {root:9,name:'Minor blues'}
].map(scale=>({...scale,octaves:1,direction:'both',bpm:50,goal:160,step:5}));

function valid(e:Exercise){
  if(!e||!scales.has(e.name)||!Number.isInteger(e.root)||!roots[e.root])return false;
  if(e.box!==undefined&&!positionsFor(e.name).includes(e.box))return false;
  const s=e.segment;
  return [1,2].includes(e.octaves)&&['both','up','down'].includes(e.direction)
    &&[e.bpm,e.goal,e.step].every(Number.isInteger)&&e.bpm>=30&&e.bpm<=e.goal&&e.goal<=240&&e.step>=1&&e.step<=210
    &&(s===undefined||(s&&e.direction==='both'&&Number.isInteger(s.first)&&Number.isInteger(s.last)
      &&s.first>=1&&s.first<s.last&&s.last<=scalePattern(e.root,e.name,e.octaves,e.box).length&&[1,2,3,4,6,8].includes(s.passes)));
}
export function recentScales(){
  try{
    const list:Exercise[]=JSON.parse(localStorage.getItem(key)??localStorage.getItem('fretquest.scales.recent.v1')??'[]');
    return list.filter(valid).slice(0,4);
  }catch{return [];}
}
const id=(e:Exercise)=>scaleId(e.root,e.name,e.octaves,e.direction,e.segment,e.box);
export function rememberScale(exercise:Exercise){
  const list=[exercise,...recentScales().filter(e=>id(e)!==id(exercise))];
  try{localStorage.setItem(key,JSON.stringify(list.slice(0,4)));}catch{/* Storage is optional. */}
}

export function exerciseFromUrl(params:URLSearchParams):Exercise|undefined{
  try{
    const exercise=JSON.parse(params.get('exercise')??'null');
    return valid(exercise)?exercise:undefined;
  }catch{return undefined;}
}

export function exerciseUrl(exercise:Exercise,adaptive:boolean){
  const params=new URLSearchParams({exercise:JSON.stringify(exercise)});
  if(!adaptive)params.set('adaptive','off');
  return 'practice.html?scales&'+params;
}
