import {writable} from 'svelte/store';
import {community} from './community.ts';
import {isHash,maxRequest,maxResponse,readJson,type Action} from './community-wire.ts';
import {scoreRequestLimit} from './score-wire.ts';
import {catalogPage} from './community-catalog.ts';
import {sameVideoDuration} from './video-reference.ts';
import {isVideoId} from './video-id.ts';
import type {Match,Profile} from './matching.ts';
import type {Anchor,Bar} from './sync.ts';

export interface CommunityTarget {
  fingerprint?:()=>Promise<import('./community-catalog.ts').Fingerprint|undefined>;
  profile:Profile;
  bars:Bar[];
  markers:()=>Anchor[]|undefined;
  apply:(proposal:Match)=>boolean;
}
export const communityTarget=writable<CommunityTarget|undefined>();

// Only trust a build-time origin, never a project, query string or suggestion.
declare const COMMUNITY_ORIGIN:string;
export function communityOrigin(host:string){
  if(typeof COMMUNITY_ORIGIN!=='undefined'&&COMMUNITY_ORIGIN)return COMMUNITY_ORIGIN;
  return host==='localhost'||host==='127.0.0.1'?'http://127.0.0.1:8787':'';
}

export class CommunityError extends Error {
  status:number;
  constructor(status:number){super('Community request failed');this.status=status;}
}

type AccountAction='score-share'|'score-get'|'score-mine'|'score-withdraw'|'fingerprint'|'providers'|'login'|'exchange'|'key'|'logout'|'mine'|'source'|'sources'|'search'|'listing'|'video'|'admin-list'|'admin-change';
export function transport(origin:string,token:string,signal:AbortSignal,send=fetch){
  return async(action:Action|AccountAction,payload:object)=>{
    if(!origin||signal.aborted)throw new CommunityError(0);
    const headers:Record<string,string>={'Content-Type':'application/json'};
    if(!['score-get','find','sources','search','providers','login','exchange'].includes(action)){
      if(!/^[a-f0-9]{64}$/.test(token))throw new CommunityError(401);
      headers.Authorization='Bearer '+token;
    }
    const body=JSON.stringify(payload);
    if(body.length>(action==='score-share'?scoreRequestLimit:maxRequest))throw new CommunityError(413);
    const response=await send(origin+'/v1/'+action,{
      method:'POST',headers,body,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal,AbortSignal.timeout(action==='exchange'?15000:8000)])
    });
    if(!response.ok)throw new CommunityError(response.status);
    return readJson(response,maxResponse);
  };
}

export function connectCommunity(origin:string,token:string,signal:AbortSignal,send=fetch){
  const request=transport(origin,token,signal,send);
  const service=community(request,()=>!!origin&&!signal.aborted);
  return {...service,async linkedRecording(profile:Profile){
    if(!profile.recordingId.startsWith('youtube.')||!origin||signal.aborted)return [];
    const video=profile.recordingId.slice(8);
    if(!isVideoId(video))return [];
    const page=catalogPage(await request('search',{version:1,query:video,page:0}));
    // The catalog is ranked. Recheck the best eligible revision against
    // the original recording before showing it as a manual suggestion.
    const item=page.items.find(i=>i.scoreId===profile.scoreId&&isHash(i.recordingId)&&
      i.videoIds?.includes(video)&&sameVideoDuration(i.duration,profile.duration));
    if(!item)return [];
    const rows=await service.find({...profile,recordingId:item.recordingId,duration:item.duration});
    return rows.filter(r=>r.id===item.id&&r.duration===item.duration&&r.videoIds?.includes(video));
  }};
}
