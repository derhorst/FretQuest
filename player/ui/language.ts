import {mount} from 'svelte';
import {language,translateMarkup} from '../src/i18n/i18n.ts';
import LanguagePicker from './shell/LanguagePicker.svelte';

document.documentElement.lang=language;
translateMarkup(document.documentElement);
for(const target of document.querySelectorAll('[data-language-picker]')){
  mount(LanguagePicker,{target});
}
