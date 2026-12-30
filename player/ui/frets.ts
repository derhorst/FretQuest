import {mount} from 'svelte';
import {initRecords} from '../src/shared.ts';
import NoteGame from './NoteGame.svelte';

await initRecords();
mount(NoteGame,{target:document.getElementById('note-game')!});
