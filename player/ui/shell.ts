import {mount} from 'svelte';
import {stylePreferences} from '../src/progress/profile.ts';
import Shell from './shell/Shell.svelte';
import {language} from '../src/i18n/i18n.ts';

export function mountShell(){
  document.documentElement.lang=language;
  stylePreferences();
  const link=document.createElement('link');
  link.rel='manifest';
  link.href='./manifest.webmanifest';
  document.head.append(link);
  const host=document.createElement('div');
  host.style.display='contents';
  document.body.prepend(host);
  mount(Shell,{target:host});
}
