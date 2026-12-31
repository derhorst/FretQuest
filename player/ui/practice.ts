import {mount,tick} from 'svelte';
import {language,tr,translateMarkup} from '../src/i18n.ts';
import {startup} from '../src/practice-state.ts';
import Practice from './Practice.svelte';
import Tuner from './Tuner.svelte';

document.documentElement.lang=language;
startup.set(tr('Loading player…'));
mount(Tuner,{target:document.body});
mount(Practice,{target:document.body});
await tick();
translateMarkup(document.documentElement);
if(location.hash==='#library' && !new URLSearchParams(location.search).has('scales')){
  document.getElementById('openLibrary')!.click();
}

// The notation engine reads its canvas and controls during module initialization.
const loading=setTimeout(()=>startup.set(tr('Still loading… If this continues, reload the page.')),8000);
try {
  await import(new URL('./player.js?v=16',import.meta.url).href);
  startup.set('');
} catch(error) {
  startup.set(tr('Could not start the player. Reload the page. ')+String(error));
} finally {
  clearTimeout(loading);
}
