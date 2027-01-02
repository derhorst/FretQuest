import {publicName,type Listing} from './community-catalog.ts';
import {pair,validDuration,validId} from './community-wire.ts';
import {validFeedback,type Feedback} from './community-rating.ts';
import {relatedVideos} from './video-id.ts';

export const providers=['github','google'] as const;
export type Provider=typeof providers[number];
export const isProvider=(value:unknown):value is Provider=>value==='github'||value==='google';
export const authorize={
  github:'https://github.com/login/oauth/authorize',
  google:'https://accounts.google.com/o/oauth2/v2/auth'
};
export type Session={token:string;provider:Provider|'key';expiresAt:number};
export const sessionLifetime=8*3600;
export const pageSize=20;
export type Cursor={createdAt:number;id:string};
export type Contribution=Cursor & Feedback & {
  scoreId:string;recordingId:string;duration:number;markers:number;hasPrint?:boolean;
  tabUrl?:string|null;listing?:Listing;
  videoIds?:string[];
  status:'pending'|'published'|'hidden'|'revoked'|'superseded';
};
export type Contributions={items:Contribution[];more:boolean;admin?:boolean};

export function randomToken(){
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function challenge(verifier:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function validCursor(value:Cursor){
  return !!value&&validId(value.id)&&Number.isSafeInteger(value.createdAt)&&value.createdAt>0;
}

export function contributions(data:Contributions):Contributions{
  if(!Array.isArray(data?.items)||data.items.length>pageSize||typeof data.more!=='boolean'||
    (data.more&&data.items.length!==pageSize))throw Error('Invalid contributions');
  const ids=new Set<string>();
  for(const item of data.items){
    pair(item);
    if(!validCursor(item)||ids.has(item.id)||!validDuration(item.duration)||
      !['pending','published','hidden','revoked','superseded'].includes(item.status)||
      !validFeedback(item)||!Number.isSafeInteger(item.markers)||
      item.markers<2||item.markers>50001)throw Error('Invalid contribution');
    ids.add(item.id);
    if(item.listing)item.listing=publicName(item.listing);
    if(item.videoIds)item.videoIds=relatedVideos(item.videoIds);
  }
  return data;
}
