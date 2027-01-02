import {publicName,type Fingerprint,type Listing} from './community-catalog.ts';
import {cleanAnchors} from './anchors.ts';
import {tabSource} from './tab-source.ts';
import {relatedVideos} from './video-id.ts';
import {timingIssue,validFeedback} from './community-rating.ts';
import {pair,submission,validDuration,validId,type Action} from './community-wire.ts';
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
          const standing=row?.standing??(row?.up||row?.down?'rated':'new');
          if(row?.version!==1||!validId(row.id)||row.scoreId!==profile.scoreId||row.recordingId!==profile.recordingId||
            !validDuration(row.duration)||standing==='low'||!validFeedback({up:row.up,down:row.down,standing}))continue;
          const anchors=cleanAnchors(row.anchors);
          const last=anchors.at(-1);
          if(anchors.length<2||!last||last.bar>profile.structure.length/2||
            last.seconds>Math.min(row.duration,profile.duration)||timingIssue(anchors,row.duration))continue;
          result.push({...profile,id:row.id,duration:row.duration,anchors,votes:{up:row.up,down:row.down},
            standing,tabUrl:tabSource(row.tabUrl),videoIds:relatedVideos(row.videoIds),origin:'community'});
        }catch{ /* A malformed response must not suppress other suggestions. */ }
      }
      return result;
    },
    async submit(source,link?:string,metadata?:Listing,print?:Fingerprint){
      const listing=publicName(metadata);
      if(metadata&&!listing)throw Error('Invalid public title');
      const tabUrl=tabSource(link);
      if(link&&!tabUrl)throw Error('Invalid source URL');
      const id=await request('submit',{...submission(source),tabUrl,...(print?{print}:{}),...(listing?{listing}:{})});
      if(!validId(id))throw Error('Invalid submission ID');
      return id;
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
    withdraw(id:string):Promise<void>;
  };
}
