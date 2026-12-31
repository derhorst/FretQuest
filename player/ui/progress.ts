import {mountShell} from './shell.ts';
import {mount} from 'svelte';
import {language} from '../src/i18n/i18n.ts';
import {initRecords} from '../src/progress/shared.ts';
import Progress from './home/Progress.svelte';
document.documentElement.lang=language;
await initRecords();
mountShell();
mount(Progress,{target:document.getElementById('progressPage')!});
