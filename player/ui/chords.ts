import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../src/progress/shared.ts';
import ChordGame from './drills/ChordGame.svelte';

await initRecords();
mount(ChordGame,{target:document.getElementById('chords-app')!});
