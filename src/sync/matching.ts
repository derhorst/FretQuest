import {tr} from '../i18n/i18n.ts';
import {compareAudio,compareScore} from './fingerprint.ts';
import {TimeMap,type Anchor,type Bar} from './sync.ts';
import {timingQuality,trust,type Standing} from './community-rating.ts';
import {videoTiming} from './video-reference.ts';
import type {Template} from './guide.ts';
import {isHash} from './community-wire.ts';

export interface Profile {
  version:1;
  scoreId:string;
  recordingId:string;
  duration:number;
  title:string;
  structure:Uint16Array;
  sound:Int8Array;
}
export interface Candidate extends Profile {
  origin?:'community';
  id:string;
  anchors:Anchor[];
  votes?:{up:number;down:number};
  standing?:Standing;
  tabUrl?:string;
  videoIds?:string[];
}
export interface MatchProvider {
  find(query:Profile):Promise<Candidate[]>;
}
export interface CommunityProvider extends MatchProvider {
  submit(candidate:Omit<Candidate,'votes'|'id'>,tabUrl?:string,metadata?:import('./community-catalog.ts').Listing):Promise<string>;
  vote(id:string,rating:1|-1):Promise<void>;
}
export interface Match {
  candidate:Candidate;
  reason:string;
  quality:number;
  rank:number;
  automatic:boolean;
  anchors:Anchor[];
  template?:Template;
  offset:number;
}

function normalized(title:string){
  return title.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'');
}
function qualityOf(map:TimeMap){
  const anchors=map.anchors;
  const span=(anchors.at(-1)!.bar-anchors[0].bar)/(map.bars.length-1);
  const confidence=anchors.reduce((sum,a)=>sum+(a.uncertain?0:Math.min(1,Math.max(0,a.confidence??1))),0)/anchors.length;
  return .35*span+.3*anchors.length/map.bars.length+.35*confidence;
}
export function match(query:Profile,bars:Bar[],candidate:Candidate):Match|undefined{
  if(candidate.version!==1 || !(candidate.sound instanceof Int8Array) ||
    !(candidate.structure instanceof Uint16Array) || !Array.isArray(candidate.anchors) ||
    candidate.sound.length>60*(candidate.duration+1) || candidate.structure.length!==2*(bars.length-1) ||
    !Number.isFinite(candidate.duration) || Math.abs(candidate.duration-query.duration)>2.2 ||
    candidate.anchors.length<2) return;
  const sameScore=query.scoreId===candidate.scoreId;
  const sameMedia=query.recordingId===candidate.recordingId;
  const linked=candidate.origin==='community'&&sameScore&&isHash(candidate.recordingId)&&
    query.recordingId.startsWith('youtube.')&&candidate.videoIds?.includes(query.recordingId.slice(8));
  if(candidate.origin==='community'&&!sameMedia&&!linked)return;
  const structure=sameScore?1:compareScore(query.structure,candidate.structure);
  if(structure<.82) return;
  const {similarity,offset}=sameMedia?{similarity:1,offset:0}:linked?{similarity:0,offset:0}:compareAudio(candidate.sound,query.sound);
  const title=normalized(query.title);
  const metadata=title.length>=4 && title!=='ohnetitel' && title===normalized(candidate.title);
  if(similarity<.82 && !metadata&&!linked) return;
  // Validate both timelines before exposing the suggestion.
  const source=new TimeMap(bars,candidate.duration);
  if(source.restore(candidate.anchors)) return;
  const map=new TimeMap(bars,query.duration);
  const reference=linked?videoTiming(map,candidate,tr('Community recording')):undefined;
  if(linked&&!reference)return;
  map.restore(reference?.anchors??source.anchors.map(a=>({...a,seconds:a.seconds+offset})));
  const quality=qualityOf(map);
  const exact=sameScore && sameMedia;
  const reason=reference?reference.template.name:exact?tr('Identical file pair'):similarity<.82?tr('Title and duration similar'):
    !sameScore?tr('Similar rhythm and chord sequence'): tr('Acoustic fingerprint');
  const up=candidate.votes?.up??0,down=candidate.votes?.down??0;
  if(![up,down].every(n=>Number.isSafeInteger(n) && n>=0)) return;
  const confidence=trust({up,down});
  const base=(exact?4:similarity<.82?1:sameScore?3:2)+.25*similarity+.2*structure;
  const rank=base+(candidate.origin==='community'
    ? .55*(.8*confidence+.2*timingQuality(map.anchors,candidate.duration))
    : .4*quality+.15*confidence);
  // Preselect the best suggestion, but never silently overwrite a player's sync.
  const automatic=candidate.origin!=='community' && sameScore && similarity>=.97 && offset===0 && Math.abs(candidate.duration-query.duration)<.15 &&
    quality>=.8 && !map.anchors.some(a=>a.uncertain) && !map.firstTempoAnomaly() && confidence>=.5;
  return {candidate,reason,quality,rank,automatic,anchors:map.anchors,offset,template:reference?.template};
}
export async function bestMatches(query:Profile,bars:Bar[],providers:MatchProvider[]){
  const results=await Promise.allSettled(providers.map(p=>p.find(query)));
  return rankMatches(query,bars,results.flatMap(result=>result.status==='fulfilled'?result.value:[]));
}
export function rankMatches(query:Profile,bars:Bar[],candidates:Candidate[]){
  const matches:Match[]=[];
  for(const entry of candidates){
    try{
      const proposal=match(query,bars,entry);
      if(proposal) matches.push(proposal);
    }catch{ /* Ignore invalid versions without losing other proposals. */ }
  }
  matches.sort((a,b)=>b.rank-a.rank || (a.candidate.id<b.candidate.id?-1:a.candidate.id>b.candidate.id?1:0));
  const top=matches[0];
  if(top && matches.slice(1).some(other=>other.automatic && top.rank-other.rank<.1 &&
    other.anchors.some(a=>top.anchors.some(b=>a.bar===b.bar && Math.abs(a.seconds-b.seconds)>.15)))) top.automatic=false;
  return matches;
}
