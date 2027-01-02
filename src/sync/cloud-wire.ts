import {isHash,validId} from './community-wire.ts';
import {tabSource} from './tab-source.ts';

export const maxScore=4*1024*1024, maxProject=24*1024*1024, maxOptions=8192;
export const licenses=['CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0','Public domain'] as const;
export type License=typeof licenses[number];
export type Permission={license:License;credit:string;url:string;label:string;confirmed:boolean;
  revisionOf?:string;alternativeTo?:string};
export type Upload={access:'private';previous?:string}|{access:'public';permission:Permission};
export type Project={
  id:string;digest:string;bytes:number;score:string;recording:string;track:number;markers:number;
  title:string;artist:string;updated:number;revision:number;public:number;
  family?:string;edition?:string;previous?:string;label?:string;license?:License;credit?:string;url?:string;
  up:number;down:number;vote:number;mine:number;
};
export type Report={id:string;title:string;artist:string;credit:string;url:string;reason:string;created:number};
export type CloudPage={items:Project[];more:boolean;admin?:boolean};
export const textField=(v:unknown,n:number)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v);
export function validUpload(data:Upload){
  if(data?.access==='private')return data.previous===undefined||isHash(data.previous);
  if(data?.access!=='public')return false;
  const p=data.permission;
  return !!p&&p.confirmed===true&&licenses.includes(p.license)&&!!textField(p.label,80)&&!!textField(p.credit,200)&&
    (p.url===''&&p.license!=='Public domain'||!!tabSource(p.url))&&
    !(p.revisionOf&&p.alternativeTo)&&[p.revisionOf,p.alternativeTo].every(v=>v===undefined||validId(v));
}
export function uploadBody(project:Blob,data:Upload){
  const options=new TextEncoder().encode(JSON.stringify(data));
  if(!validUpload(data)||options.length>maxOptions||project.size>maxProject)throw Error('Invalid project upload');
  const prefix=new DataView(new ArrayBuffer(4));
  prefix.setUint32(0,options.length);
  return new Blob([prefix,options,project],{type:'application/octet-stream'});
}
