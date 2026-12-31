import test from 'node:test';
import assert from 'node:assert/strict';
import {essentials,recentScales,rememberScale,exerciseFromUrl,exerciseUrl} from '../player/src/scales/scale-history.ts';

test('Recent scales keep sections and updated tempos in play order',()=>{
  let raw='invalid JSON';
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value;}
  }});
  try{
    assert.deepEqual(recentScales(),[]);
    raw=JSON.stringify([{...essentials[0],root:12},null]);
    assert.deepEqual(recentScales(),[]);
    essentials.forEach(rememberScale);
    assert.deepEqual(recentScales(),essentials.slice(-4).reverse());
    const part={...essentials[5],segment:{first:2,last:4,passes:3}};
    rememberScale(part);
    rememberScale(essentials[5]);
    const updated={...part,bpm:75,goal:130,step:10};
    rememberScale(updated);
    assert.deepEqual(recentScales(),[updated,essentials[5],essentials[4],essentials[3]]);
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
});

test('Scale links preserve the chosen pattern, segment and tempo and reject malformed input',()=>{
  const exercise={...essentials[0],root:9,box:3,bpm:65,segment:{first:3,last:10,passes:4}};
  const url=new URL(exerciseUrl(exercise,false),'https://example.org/Fretted/player/scales.html');
  assert.equal(url.pathname,'/Fretted/player/practice.html');
  assert.equal(url.searchParams.get('adaptive'),'off');
  assert.deepEqual(exerciseFromUrl(url.searchParams),exercise);
  for(const raw of ['{',JSON.stringify({...exercise,box:10}),JSON.stringify({...exercise,bpm:0})]){
    url.searchParams.set('exercise',raw);
    assert.equal(exerciseFromUrl(url.searchParams),undefined);
  }
});
