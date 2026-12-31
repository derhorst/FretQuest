import {mountShell} from '../shell/mount.ts';
mountShell();
import {mount,tick} from 'svelte';
import {language,tr,translateMarkup} from '../i18n/i18n.ts';
import ScaleOptions from '../scales/ScaleOptions.svelte';

document.documentElement.lang=language;
document.title=tr('Fretted – Scales');
mount(ScaleOptions,{target:document.body,props:{picker:true}});
await tick();
translateMarkup(document.documentElement);
