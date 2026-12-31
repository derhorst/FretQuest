import {mountShell} from '../shell/mount.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../progress/shared.ts';
import ChordGame from '../drills/ChordGame.svelte';

await initRecords();
mount(ChordGame,{target:document.getElementById('chords-app')!});
