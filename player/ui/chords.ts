import {mount} from 'svelte';
import {initRecords} from '../src/shared.ts';
import ChordGame from './ChordGame.svelte';

await initRecords();
mount(ChordGame,{target:document.getElementById('chords-app')!});
