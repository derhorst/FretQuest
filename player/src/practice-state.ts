import {writable} from 'svelte/store';
import type {Ranking} from './ranking.ts';
import type {SongLibrary} from './song-library.ts';

export const songs=writable<SongLibrary>();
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
export const playDisabled=writable(true);
export const exerciseDone=writable(false);
export const loopPending=writable(false);
export const roundLabel=writable('');
export const bestTempo=writable('');
export const autoLabel=writable('');
export const testSignal=writable(false);
export const scoreName=writable('');
export const tuningLabel=writable('');
export const trackChoices=writable<{name:string;index:number;playable:boolean}[]>([]);
export const selectedTrack=writable(0);
