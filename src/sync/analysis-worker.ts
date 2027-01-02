import {detectMeter} from './meter.ts';
import {tr} from '../i18n/i18n.ts';
import {refineEdges} from './edge-sync.ts';
import {refineChords,refineSheetPulse,refineFreeChanges} from './chord-sync.ts';
import {features, refineAttacks, transients, type RequestData} from './align.ts';
import {matchRecording} from './recording-match.ts';
import {checkPickedGaps,pickingCues,refinePicking} from './picking.ts';
import type {Anchor} from './anchors.ts';

interface Analysis {audio:Float32Array;flux:Float32Array}
type AudioInput={samples:Float32Array}|{pcm:Blob};

async function extract(input:AudioInput):Promise<Analysis>{
  const status=tr('Analyzing pitches and attacks…');
  self.postMessage({status});
  if('samples' in input){
    const audio=features(input.samples,undefined,percent=>self.postMessage({status,percent}));
    return {audio,flux:transients(input.samples)};
  }
  const response=await fetch(new URL('./spectrum.wasm',import.meta.url));
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  const pcm=new Float32Array(await input.pcm.arrayBuffer());
  return {audio:features(pcm,instance.exports),flux:transients(pcm)};
}

function openCache():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('guitar-detect.features',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('chroma');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=req.onblocked=()=>reject();
  });
}

async function analyze(id:string, input:AudioInput) {
  const db=await openCache().catch(()=>null);
  const key='v2.'+id;
  try {
    if(db) {
      const cached=await new Promise<Analysis|undefined>((resolve,reject)=>{
        const req=db.transaction('chroma').objectStore('chroma').get(key);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject();
      }).catch(()=>null);
      if(cached?.audio instanceof Float32Array && cached.flux instanceof Float32Array) return cached;
    }
    const data=await extract(input);
    if(db) {
      try {
        await new Promise<void>((resolve,reject)=>{
          const tx=db.transaction('chroma','readwrite');
          tx.objectStore('chroma').put(data,key);
          tx.oncomplete=()=>resolve();
          tx.onabort=()=>reject();
        });
      } catch { /* Optional cache may be full. */ }
    }
    return data;
  } finally { db?.close(); }
}

self.onmessage=async({data}:MessageEvent<RequestData & AudioInput & {review?:Anchor[]}>)=>{
  try {
    const {audio,flux}=await analyze(data.id,data);
    if(data.review){
      checkPickedGaps(pickingCues(data,data.manualTranspose),data.review,audio,flux);
      self.postMessage({anchors:data.review});
      return;
    }
    self.postMessage({status:tr('Matching bars…')});
    const {timeline,anchors,transpose,picked}=matchRecording(data,audio);
    refineAttacks(timeline,anchors,flux);
    if(picked)refinePicking(timeline,anchors,audio,flux);
    self.postMessage({status:tr('Matching chords and strums…')});
    const meter=detectMeter(anchors,flux);
    const adjusted=(refineChords(timeline,anchors,audio,flux)??0)+refineSheetPulse(timeline,anchors,flux)
      +refineFreeChanges(timeline,anchors,audio,flux,meter);
    refineEdges(timeline,anchors,audio,flux);
    self.postMessage({anchors,adjusted,meter,transpose});
  } catch(e) {
    self.postMessage({error:e instanceof Error ? e.message : tr('Analysis failed.')});
  }
};
