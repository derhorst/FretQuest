import {mountShell} from '../shell/mount.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../progress/shared.ts';
import NoteGame from '../drills/NoteGame.svelte';

await initRecords();
mount(NoteGame,{target:document.getElementById('note-game')!});
