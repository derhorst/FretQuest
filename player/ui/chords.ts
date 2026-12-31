import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../src/shared.ts';
import ChordGame from './ChordGame.svelte';
import Tuner from './Tuner.svelte';

await initRecords();
mount(Tuner,{target:document.body});
mount(ChordGame,{target:document.getElementById('chords-app')!});
