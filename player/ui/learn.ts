import {mount} from 'svelte';
import {initRecords} from '../src/shared.ts';
import Learning from './Learning.svelte';

await initRecords();
mount(Learning,{target:document.getElementById('learn-app')!});
