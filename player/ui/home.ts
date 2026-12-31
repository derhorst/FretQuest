import {mountShell} from './shell.ts';
mountShell();
import {mount} from 'svelte';
import {language} from '../src/i18n.ts';
import Home from './Home.svelte';

document.documentElement.lang=language;
mount(Home,{target:document.getElementById('home')!});
