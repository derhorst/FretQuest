import {mount} from 'svelte';
import {editor} from '../src/main.ts';
import RecordingSummary from './RecordingSummary.svelte';
import RecordingControls from './RecordingControls.svelte';

mount(RecordingSummary,{
  target:document.getElementById('recordingSummary')!,
  props:{toggle:()=>editor.toggleSync()}
});
mount(RecordingControls,{
  target:document.getElementById('recordingControls')!,
  props:{
    play:()=>document.getElementById('play')!.click(),
    detach:()=>editor.close(),
    saveLead:(value:number)=>editor.saveLead(value)
  }
});
