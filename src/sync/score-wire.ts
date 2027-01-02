import {isHash,validId} from './community-wire.ts';
import {tabSource} from './tab-source.ts';
import {isVideoId} from './video-id.ts';

export const maxScoreBytes=256*1024;
export const scoreRequestLimit=4*Math.ceil(maxScoreBytes/3)+8192;
export const maxMemberScores=100,maxMemberBytes=5*1024*1024;
export const licenses=['CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0','Public domain'] as const;
export type License=typeof licenses[number];
export type ScoreMeta={
  title:string;artist:string;credit:string;license:License;url:string;
  track:number;ext:string;videoId?:string;
};
export type SharedScore=ScoreMeta & {id:string;scoreId:string;bytes:number};
export type OwnedScore=SharedScore & {hidden:boolean};
export const textTab=/^\.(txt|tab|crd|cho|chopro|chordpro|chords|pro|atex|alphatex)$/;
export const scoreFormat=(ext:string)=>textTab.test(ext)||/^\.(fretarr|gp[3-8]?|gpx|midi?|musicxml|xml|mxl)$/.test(ext);
const text=(s:unknown)=>typeof s==='string'&&s.length<=200&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s);
export function validMeta(m:ScoreMeta){
  return !!m&&text(m.title)&&!!m.title.trim()&&text(m.artist)&&text(m.credit)&&!!m.credit.trim()&&
    licenses.includes(m.license)&&(m.url===''?m.license!=='Public domain':!!tabSource(m.url))&&
    Number.isInteger(m.track)&&m.track>=0&&m.track<1024&&typeof m.ext==='string'&&scoreFormat(m.ext)&&
    (m.videoId===undefined||isVideoId(m.videoId));
}
export function validScore(s:SharedScore){
  return validMeta(s)&&validId(s.id)&&isHash(s.scoreId)&&Number.isInteger(s.bytes)&&s.bytes>0&&s.bytes<=maxScoreBytes;
}
export function encodeScore(bytes:Uint8Array){
  if(!bytes.length||bytes.length>maxScoreBytes)throw new RangeError('Invalid score size');
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
export function decodeScore(value:string){
  if(typeof value!=='string'||!value||value.length>4*Math.ceil(maxScoreBytes/3))throw new RangeError('Invalid score size');
  const raw=atob(value);
  if(!raw.length||raw.length>maxScoreBytes)throw new RangeError('Invalid score size');
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}
