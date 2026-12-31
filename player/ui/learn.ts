import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../src/shared.ts';
import Learning from './Learning.svelte';
import Tuner from './Tuner.svelte';

await initRecords();
mount(Tuner,{target:document.body});
mount(Learning,{target:document.getElementById('learn-app')!});
