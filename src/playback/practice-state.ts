import {derived,writable} from 'svelte/store';
import {displaySong,type Info} from '../library/song-meta.ts';
import {starterFromQuery} from '../library/starter-songs.ts';
import type {Ranking} from './ranking.ts';

// Choose the visible page before the asynchronous notation engine starts.
export function songRoute(params:URLSearchParams){
  const key=params.has('scales')?null:params.get('song');
  const starter=key||params.has('scales')?undefined:starterFromQuery(params);
  const song=!!(key||starter);
  const review=song?params.get('review'):null;
  const direct=song&&!review&&params.get('play')==='1';
  return {key,starter,review,direct,overview:song&&!direct&&!review};
}

export const activeStarter=writable<import('../library/starter-songs.ts').StarterSelection|undefined>();
export const libraryStatus=writable('');
export const startup=writable('');
export const upcoming=writable({name:'–',detail:'',idle:true,grip:false});
export const heardNote=writable('');
export const level=writable(0);
export const progress=writable({done:0,total:0,details:''});
export const verdict=writable({text:'',kind:''});
export const leaderboard=writable<{
  points:number;total:number;status:string;entries:Ranking['entries'];latest:Ranking['latest']
}>({points:0,total:0,status:'',entries:[],latest:null});
export const calibrationText=writable('');
export const calibrationDots=writable({current:-1,tapped:new Set<number>()});
export const pauseMenu=writable<()=>void>(()=>{});

// Mounted before alphaTab loads. The engine publishes its actions once ready.
export const actions=writable<typeof import('./main.ts').controls>();
export const videoFormOpen=writable(false);
export const playLabel=writable('');
export const countProgress=writable('');
export const playbackReady=writable(false);
export const videoLoading=writable<boolean|'starting'>(false);
export const playDisabled=derived([playbackReady,videoLoading],([ready,loading])=>!ready||!!loading);
export const exerciseDone=writable(false);
export const loopPending=writable(false);
export const roundLabel=writable('');
export const bestTempo=writable('');
export const autoLabel=writable('');
export const testSignal=writable(false);
export const scoreDetails=writable<Info>({title:'',artist:''});
export const scoreName=derived(scoreDetails,displaySong);
export const tuningLabel=writable('');
export const songCapo=writable<{automatic:number;override?:number}|undefined>();
export const capoLocked=writable(false);
export const trackChoices=writable<{name:string;index:number;playable:boolean}[]>([]);
export const selectedTrack=writable(0);
export const nextName=writable('');
export const streak=writable(0);
export const performanceResult=writable<{title:string;hits:number;errors:number;detail:string}|null>(null);
export const loopRange=writable<{a?:number;b?:number}>({});
export type PlayerView='play'|'practice'|'edit';
export const playerView=writable<PlayerView>('play');
export const barHistory=writable<import('./sections.ts').Section[]>([]);
export const songBook=writable<import('./song-book.ts').SongBook|undefined>();
export const overviewOpen=writable(false);
export const overviewError=writable('');
export const directPlay=writable(false);
export const songLoop=writable<import('./song-book.ts').SongLoop|undefined>();
export const inLead=writable(false);
export const songReport=writable<import('./song-analysis.ts').Report|undefined>();
export const coachedBar=writable<{number:number;passes:number;rate:number}|undefined>();
export const boosted=writable(0);
