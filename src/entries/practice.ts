import {mountShell} from '../shell/mount.ts';
mountShell();
import {mount,tick} from 'svelte';
import {language,tr,translateMarkup} from '../i18n/i18n.ts';
import {actions,activeStarter,overviewOpen,songRoute,startup} from '../playback/practice-state.ts';
import Practice from '../playback/Practice.svelte';

document.documentElement.lang=language;
const route=songRoute(new URLSearchParams(location.search));
overviewOpen.set(route.overview);
activeStarter.set(route.starter);
if(!route.overview)startup.set(tr('Loading player…'));
mount(Practice,{target:document.body});
await tick();
translateMarkup(document.documentElement);

// The notation engine reads its canvas and controls during module initialization.
const loading=setTimeout(()=>startup.set(tr('Still loading… If this continues, reload the page.')),8000);
try {
  const {controls}=await import('../playback/main.ts');
  actions.set(controls);
  startup.set('');
} catch(error) {
  startup.set(tr('Could not start the player. Reload the page. ')+String(error));
} finally {
  clearTimeout(loading);
}
