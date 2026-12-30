<script lang="ts">
  import {language, languageKey, tr} from '../src/i18n.ts';

  function changeLanguage(event: Event & {currentTarget: HTMLSelectElement}) {
    const picker = event.currentTarget;
    try {
      localStorage.setItem(languageKey, picker.value);
    } catch {
      picker.value = language;
      alert(language === 'en'
        ? 'Allow browser storage to save your language.'
        : 'Erlaube das Speichern im Browser, um die Sprache zu ändern.');
      return;
    }
    location.reload();
  }
</script>

<label class="language-choice">
  <span>{tr('Sprache')}</span>
  <select value={language} onchange={changeLanguage} translate="no">
    <option value="en" lang="en">English</option>
    <option value="de" lang="de">Deutsch</option>
  </select>
  <small>{tr('Seite wird neu geladen')}</small>
</label>
