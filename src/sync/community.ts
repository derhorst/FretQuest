import {cleanTiming,isHash} from '../studio/transfer.ts';
import type {Candidate,CommunityProvider,Profile} from './matching.ts';

// Wire contract for a future Worker. Never post a Profile or a local project.
type Pair=Pick<Profile,'scoreId'|'recordingId'>;
export type Transport=(action:'find'|'submit'|'vote',body:object)=>Promise<unknown>;
function pair(source:Pair){
  const {scoreId,recordingId}=source;
  if(!isHash(scoreId)||typeof recordingId!=='string'||(!isHash(recordingId)&&!/^youtube\.[\w-]{11}$/.test(recordingId)))
    throw Error('Unsupported source');
  return {version:1,scoreId,recordingId};
}
const validId=(s:unknown):s is string=>typeof s==='string'&&/^[\w-]{1,80}$/.test(s);
const validDuration=(n:number)=>Number.isFinite(n)&&n>0&&n<=86400;
export function submission(source:Omit<Candidate,'votes'|'id'>){
  const {anchors}=cleanTiming({anchors:source.anchors});
  if(!validDuration(source.duration)||anchors.length<2||anchors.at(-1)!.seconds>source.duration)
    throw Error('Invalid timeline');
  return {...pair(source),duration:source.duration,anchors};
}

// Inject only after opt-in. The host can revoke consent while a request is pending.
export function community(send:Transport,consent:()=>boolean):CommunityProvider{
  const request=async(action:Parameters<Transport>[0],payload:object)=>{
    if(!consent())throw Error('Community access disabled');
    const data=await send(action,payload);
    if(!consent())throw Error('Community access disabled');
    return data;
  };
  return {
    async find(profile){
      if(!consent())return [];
      const data=await request('find',pair(profile));
      if(!Array.isArray(data)||data.length>10)return [];
      const result:Candidate[]=[];
      for(const row of data){
        try{
          if(row?.version!==1||!validId(row.id)||row.scoreId!==profile.scoreId||row.recordingId!==profile.recordingId||
            !validDuration(row.duration)||!Number.isSafeInteger(row.up)||row.up<0||!Number.isSafeInteger(row.down)||row.down<0)continue;
          const {anchors}=cleanTiming({anchors:row.anchors});
          if(anchors.length<2||anchors.length>profile.structure.length/2+1||anchors.at(-1)!.seconds>row.duration)continue;
          result.push({...profile,id:row.id,duration:row.duration,anchors,votes:{up:row.up,down:row.down},origin:'community'});
        }catch{ /* A malformed response must not suppress other suggestions. */ }
      }
      return result;
    },
    async submit(source){
      const id=await request('submit',submission(source));
      if(!validId(id))throw Error('Invalid submission ID');
      return id;
    },
    async vote(id,rating){
      if(!validId(id)||(rating!==1&&rating!==-1))throw Error('Invalid vote');
      await request('vote',{version:1,id,rating});
    }
  };
}
