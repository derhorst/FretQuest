export const adminViews=['contributions','scores','members','history'] as const;
export type AdminView=typeof adminViews[number];
export const adminActions=['remove','restore','block','unblock'] as const;
export type AdminAction=typeof adminActions[number];
export const adminPageSize=20;
export const reasonLimit=300;
export const searchLimit=120;

export interface ProposalRow {
  id:string;author:string;createdAt:number;scoreId:string;recordingId:string;
  tabUrl:string|null;videoIds:string[];markers:number;up:number;down:number;
  state:'published'|'removed'|'blocked'|'low';
}
export interface ScoreRow {
  id:string;author:string;createdAt:number;scoreId:string;title:string;artist:string;credit:string;url:string;
  bytes:number;state:'published'|'removed'|'blocked';
}
export interface MemberRow {id:string;blocked:number;count:number;self:number}
export interface HistoryRow {id:number;actor:string;createdAt:number;target:string;action:AdminAction|'invite';reason:string}
export type AdminRow=ProposalRow|ScoreRow|MemberRow|HistoryRow;
export type AdminPage={items:AdminRow[];more:boolean;until:number};
