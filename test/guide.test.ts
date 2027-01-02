import {test} from 'node:test';
import assert from 'node:assert/strict';
import {project,scoreTemplate,localTemplates,offsetDraft} from '../src/sync/guide.ts';
import {TimeMap} from '../src/sync/sync.ts';
import {initRecords,records,reflectRecords} from '../src/progress/shared.ts';

const bars=[0,2,4,7,10].map((time,i)=>({time,label:String(i)}));
const local={name:'take',local:true,times:[1,3,6,9,12]};

test('looking up local video templates scans a large library once and picks up appended entries',async t=>{
  for(const [key,value] of Object.entries({window:new EventTarget(),localStorage:{setItem(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else Reflect.deleteProperty(globalThis,key);});
  }
  const data=new Map<string,string>();
  for(let i=0;i<1000;i++)data.set('guitar-detect.sync.v1.other.'+i,'[]');
  const keys=t.mock.method(data,'keys');
  await initRecords({load:async()=>data,put:async()=>{}});
  assert.equal(localTemplates(records,'score',bars).length,0);
  assert.equal(keys.mock.callCount(),1);
  reflectRecords(new Map([['guitar-detect.sync.v1.score.'+'a'.repeat(64),'[{"bar":0,"seconds":1}]']]));
  assert.deepEqual(localTemplates(records,'score',bars)[0].times,[1,3,5,8,11]);
  assert.equal(keys.mock.callCount(),2);
});

test('one video offset moves the whole performance without changing bar lengths or clipping markers',()=>{
  const map=new TimeMap(bars,13);
  for(const ms of [-500,0,500]){
    const draft=offsetDraft(local,map.duration,ms)!;
    assert.deepEqual(project(local,map,draft).positions,local.times.map(t=>t+ms/1000));
  }
  assert.deepEqual(offsetDraft(local,map.duration,0),[]);
  assert.equal(offsetDraft(local,map.duration,-1001),undefined);
  assert.equal(offsetDraft(local,map.duration,1001),undefined);
  assert.equal(offsetDraft(local,map.duration,NaN),undefined);
  assert.equal(offsetDraft(scoreTemplate(bars),map.duration,0),undefined);
});

test('assistant compares durations and respects GP tempo changes',()=>{
  const map=new TimeMap(bars,15);
  assert.deepEqual(project(scoreTemplate(bars),map,[]).positions,[0,3,6,10.5,15]);
  assert.deepEqual(project(scoreTemplate(bars),map,[{bar:0,seconds:2}]).positions,[2,4,6,9,12]);
  assert.deepEqual(map.anchors,[]);
});

test('same recording retains offset and expressive timing despite different outro lengths',()=>{
  const map=new TimeMap(bars,20);
  assert.deepEqual(project(local,map,[]).positions,local.times);
  const two=[{bar:0,seconds:3},{bar:2,seconds:9}];
  const result=project(local,map,two);
  assert.deepEqual(result.positions,[3,5.4,9,12.6,16.2]);
  assert.deepEqual(result.anchors.filter(a=>a.confidence===undefined),two);
  assert.deepEqual(local.times,[1,3,6,9,12]);
});

test('multiple confirmations warp each interval independently and omit out-of-video estimates',()=>{
  const map=new TimeMap(bars,12);
  const fixed=[{bar:1,seconds:1},{bar:2,seconds:7},{bar:3,seconds:10}];
  const result=project(local,map,fixed);
  assert.deepEqual(result.positions,[-3,1,7,10,13]);
  assert.deepEqual(result.anchors,fixed);
  assert.throws(()=>project(local,map,[fixed[2],fixed[1]]));
  assert.throws(()=>project({...local,times:[0,1,1,3,4]},map,[]));
});

test('templates discover saved local maps only for the current score, with legacy fallback',()=>{
  const prefix='guitar-detect.sync.v1.';
  const id='a'.repeat(64);
  const key=prefix+'score.'+id;
  const data=JSON.stringify([{bar:0,seconds:1},{bar:2,seconds:6,confidence:.85}]);
  const files=new Map([[key,data],[key+'.label','Demo.ogg'],[prefix+'other.'+id,data],
    [prefix+'score.youtube.12345678901',data],[prefix+'score.'+'b'.repeat(64),'bad'],
    [prefix+'score.'+'c'.repeat(64),'[]']]);
  const storage={get length(){return files.size;},key:(i:number)=>[...files.keys()][i],getItem:(k:string)=>files.get(k)??null} as Storage;
  const list=localTemplates(storage,'score',bars);
  assert.equal(list.length,1);
  assert.match(list[0].name,/Demo.ogg/);
  assert.equal(list[0].times[1],3.5);
  files.delete(key+'.label');
  assert.match(localTemplates(storage,'score',bars)[0].name,/aaaaaaa/);
  assert.equal(files.get(key),data);
});

test('legacy cuts restore every bar and preserve manual corrections',()=>{
  const map=new TimeMap(bars,16);
  const old=[{bar:0,seconds:1,confidence:.7},{bar:1,seconds:4,skipped:true,confidence:0},
    {bar:2,seconds:4,skipped:true,confidence:0},{bar:3,seconds:4},{bar:4,seconds:8,confidence:.8}];
  assert.equal(map.restore(old),true);
  assert.equal(map.media(7),4);
  const times=bars.map(b=>map.media(b.time));
  assert.ok(times.every((t,i)=>!i || t>times[i-1]));
  const proposal=project({name:'restored',local:true,times},map,[{bar:3,seconds:4}]);
  assert.equal(proposal.anchors.length,bars.length);
  assert.equal(map.restore(proposal.anchors),false);
  assert.ok(map.pin(1,2));
  assert.throws(()=>project({name:'invalid',local:true,times:[1,4,4,4,8]},map,[]));
});
