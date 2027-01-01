import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';

// Probe the public API without any real song IDs, credentials or writes.
const config=JSON.parse(await readFile(new URL('./wrangler.jsonc',import.meta.url),'utf8'));
const endpoint=new URL(process.argv[2]??'http://127.0.0.1:8787');
const local=endpoint.origin==='http://127.0.0.1:8787';
if(endpoint.href!==endpoint.origin+'/'||(!local&&endpoint.protocol!=='https:'))
  throw Error('Expected the HTTPS Worker origin or the local development endpoint.');
const {APP_ORIGINS}=(local?config:config.env.production).vars;
const origin=APP_ORIGINS.split(',')[0];
const hash=()=>randomBytes(32).toString('hex');
const recording={version:1,recordingId:hash()};
const pair={...recording,scoreId:hash()};
async function check(path,status,source=origin,method='POST'){
  const headers={Origin:source,'Content-Type':'application/json'};
  if(method==='OPTIONS'){
    headers['Access-Control-Request-Method']='POST';
    headers['Access-Control-Request-Headers']='authorization,content-type';
  }
  const response=await fetch(new URL('/v1/'+path,endpoint),{
    method,headers,body:method==='POST'?JSON.stringify(path==='sources'?recording:pair):undefined,
    redirect:'error',signal:AbortSignal.timeout(10000)
  });
  assert.equal(response.status,status,method+' '+path+' returned '+response.status);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),status===403?null:origin);
  if(status===200){
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    assert.deepEqual(await response.json(),[]);
  }else await response.body?.cancel();
  console.log(method,path,status);
}
await check('find',204,origin,'OPTIONS');
await check('find',200);
await check('sources',200);
await check('find',403,'https://example.invalid');
await check('submit',401);
await check('source',401);
await check('admin-list',401);
await check('admin-change',401);
