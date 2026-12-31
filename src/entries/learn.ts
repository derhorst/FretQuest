import {mountShell} from '../shell/mount.ts';
mountShell();
import {mount} from 'svelte';
import {initRecords} from '../progress/shared.ts';
import Learning from '../course/Learning.svelte';

await initRecords();
mount(Learning,{target:document.getElementById('learn-app')!});
