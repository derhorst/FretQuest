import {mountShell} from '../shell/mount.ts';
mountShell();
import {mount} from 'svelte';
import {language} from '../i18n/i18n.ts';
import Home from '../home/Home.svelte';

document.documentElement.lang=language;
mount(Home,{target:document.getElementById('home')!});
