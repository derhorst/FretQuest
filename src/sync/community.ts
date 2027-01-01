import {cleanAnchors} from './anchors.ts';
import {pair,submission,validDuration,validId,reportReasons,type Action,type ReportReason} from './community-wire.ts';
import type {Candidate,CommunityProvider} from './matching.ts';
export {submission} from './community-wire.ts';

export type Transport=(action:Action,body:object)=>Promise<unknown>;

// Inject only after opt-in. The host can revoke consent while a request is pending.
export function community(send:Transport,consent:()=>boolean){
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
          const anchors=cleanAnchors(row.anchors);
          const last=anchors.at(-1);
          if(anchors.length<2||!last||last.bar>profile.structure.length/2||
            last.seconds>Math.min(row.duration,profile.duration))continue;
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
    async report(id:string,reason:ReportReason){
      if(!validId(id)||!reportReasons.includes(reason))throw Error('Invalid report');
      await request('report',{version:1,id,reason});
    },
    async withdraw(id:string){
      if(!validId(id))throw Error('Invalid proposal');
      await request('withdraw',{version:1,id});
    },
    async vote(id,rating){
      if(!validId(id)||(rating!==1&&rating!==-1))throw Error('Invalid vote');
      await request('vote',{version:1,id,rating});
    }
  } satisfies CommunityProvider & {
    report(id:string,reason:ReportReason):Promise<void>;
    withdraw(id:string):Promise<void>;
  };
}
