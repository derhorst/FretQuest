import {mountShell} from './shell.ts';
mountShell();
import {mount,tick} from 'svelte';
import {language,tr,translateMarkup} from '../src/i18n/i18n.ts';
import {mountDrop} from '../src/library/file-drop.ts';
import SongLibrary from './library/SongLibrary.svelte';

document.documentElement.lang=language;
document.title='Fretted · '+tr('My songs');
mount(SongLibrary,{target:document.body});
await tick();
translateMarkup(document.documentElement);
mountDrop();
