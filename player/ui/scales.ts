import {mountShell} from './shell.ts';
mountShell();
import {mount,tick} from 'svelte';
import {language,tr,translateMarkup} from '../src/i18n.ts';
import ScaleOptions from './ScaleOptions.svelte';

document.documentElement.lang=language;
document.title=tr('FretQuest – Scales');
mount(ScaleOptions,{target:document.body,props:{picker:true}});
await tick();
translateMarkup(document.documentElement);
