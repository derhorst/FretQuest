import {mountShell} from './shell.ts';
mountShell();
import {mount,tick} from 'svelte';
import {language,tr,translateMarkup} from '../src/i18n.ts';
import {mountDrop} from '../src/file-drop.ts';
import SongLibrary from './SongLibrary.svelte';

document.documentElement.lang=language;
document.title='FretQuest · '+tr('My songs');
mount(SongLibrary,{target:document.body});
await tick();
translateMarkup(document.documentElement);
mountDrop();
