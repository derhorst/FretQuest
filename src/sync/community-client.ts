import {writable} from 'svelte/store';
import {community} from './community.ts';
import {maxRequest,maxResponse,readJson} from './community-wire.ts';
import type {Match,Profile} from './matching.ts';
import type {Anchor,Bar} from './sync.ts';

export interface CommunityTarget {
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

export function connectCommunity(origin:string,token:string,signal:AbortSignal,send=fetch){
  const enabled=()=>!!origin&&!signal.aborted;
  return community(async(action,payload)=>{
    const headers:Record<string,string>={'Content-Type':'application/json'};
    if(action!=='find'){
      if(!/^[a-f0-9]{64}$/.test(token))throw new CommunityError(401);
      headers.Authorization='Bearer '+token;
    }
    const body=JSON.stringify(payload);
    if(body.length>maxRequest)throw new CommunityError(413);
    const response=await send(origin+'/v1/'+action,{
      method:'POST',headers,body,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])
    });
    if(!response.ok)throw new CommunityError(response.status);
    return readJson(response,maxResponse);
  },enabled);
}
