import {writable} from 'svelte/store';
import {tr} from './i18n.ts';
import type {Meter} from './meter.ts';

export const recordingInfo=writable('');
export const recordingStatus=writable('');
export const recordingTime=writable('');
export const listenLabel=writable(tr('Listen'));
export const listenDisabled=writable(false);
export const syncVisible=writable(false);
export const hasLocalRecording=writable(false);
export const detectedMeter=writable<Meter|undefined>();
export const cursorLead=writable(40);
