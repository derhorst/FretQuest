import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../src/progress/shared.ts';
import NoteGame from './drills/NoteGame.svelte';

await initRecords();
mount(NoteGame,{target:document.getElementById('note-game')!});
