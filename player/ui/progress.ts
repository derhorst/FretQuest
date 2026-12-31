import {mountShell} from './shell.ts';
import {mount} from 'svelte';
import {language} from '../src/i18n.ts';
import {initRecords} from '../src/shared.ts';
import Progress from './Progress.svelte';
document.documentElement.lang=language;
await initRecords();
mountShell();
mount(Progress,{target:document.getElementById('progressPage')!});
