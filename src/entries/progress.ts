import {mountShell} from '../shell/mount.ts';
import {mount} from 'svelte';
import {language} from '../i18n/i18n.ts';
import {initRecords} from '../progress/shared.ts';
import Progress from '../home/Progress.svelte';
document.documentElement.lang=language;
await initRecords();
mountShell();
mount(Progress,{target:document.getElementById('progressPage')!});
