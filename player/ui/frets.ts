import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../src/shared.ts';
import NoteGame from './NoteGame.svelte';
import Tuner from './Tuner.svelte';

await initRecords();
mount(Tuner,{target:document.body});
mount(NoteGame,{target:document.getElementById('note-game')!});
