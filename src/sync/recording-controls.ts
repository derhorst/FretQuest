import {writable} from 'svelte/store';
import {tr} from '../i18n/i18n.ts';
import type {Meter} from './meter.ts';

export const recordingInfo=writable('');
export const recordingDuration=writable(0);
export const recordingStatus=writable('');
export const recordingTime=writable('');
export const listenLabel=writable(tr('Listen'));
export const listenDisabled=writable(false);
export const detectedMeter=writable<Meter|undefined>();
export const cursorLead=writable(40);
export const reviewCount=writable(0);
export const repeatConflict=writable(false);
export const structureNotice=writable('');
export const canUnpin=writable(false);
export const waveZoom=writable({scale:'1×',fit:true,limit:false});
export const matchMessage=writable('');
export const matchOptions=writable<{label:string;apply:()=>void}[]>([]);
