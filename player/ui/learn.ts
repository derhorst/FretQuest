import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../src/progress/shared.ts';
import Learning from './course/Learning.svelte';

await initRecords();
mount(Learning,{target:document.getElementById('learn-app')!});
