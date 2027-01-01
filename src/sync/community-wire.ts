import {cleanAnchors,type Anchor} from './anchors.ts';

// The browser and the Worker share this allow-list. A local Profile is never serialized.
export const maxRequest=128*1024;
export const maxResponse=10*(maxRequest+2048);
export const isHash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const validId=(s:unknown):s is string=>typeof s==='string'&&/^[\w-]{1,80}$/.test(s);
export const validDuration=(n:number)=>Number.isFinite(n)&&n>0&&n<=86400;
export type Action='find'|'submit'|'vote'|'withdraw';
type Pair={scoreId:string;recordingId:string};
export const isRecording=(value:unknown):value is string=>typeof value==='string'&&(isHash(value)||/^youtube\.[\w-]{11}$/.test(value));
export function pair({scoreId,recordingId}:Pair){
  if(!isHash(scoreId)||!isRecording(recordingId))
    throw Error('Unsupported source');
  return {version:1 as const,scoreId,recordingId};
}

export function submission(source:Pair&{anchors:Anchor[];duration:number}){
  const anchors=cleanAnchors(source.anchors);
  if(!validDuration(source.duration)||anchors.length<2||anchors.at(-1)!.seconds>source.duration)
    throw Error('Invalid timeline');
  return {...pair(source),duration:source.duration,anchors};
}

// Limit the decoded stream too, even if the peer omits Content-Length.
export async function readJson(message:Request|Response,limit:number){
  const reader=message.body?.getReader();
  if(!reader)throw Error('Empty body');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let text='',size=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit)throw new RangeError('Body too large');
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  }finally{await reader.cancel().catch(()=>{});}
}
