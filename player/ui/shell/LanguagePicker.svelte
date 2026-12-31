<script lang="ts">
  import {language, languageKey, tr} from '../../src/i18n/i18n.ts';

  function changeLanguage(event: Event & {currentTarget: HTMLSelectElement}) {
    const picker = event.currentTarget;
    try {
      localStorage.setItem(languageKey, picker.value);
    } catch {
      picker.value = language;
      alert(tr('Allow browser storage to save your language.'));
      return;
    }
    location.reload();
  }
</script>

<label class="language-choice">
  <span>{tr('Language')}</span>
  <select value={language} onchange={changeLanguage} translate="no">
    <option value="en" lang="en">English</option>
    <option value="de" lang="de">Deutsch</option>
  </select>
  <small>{tr('Reloads the page')}</small>
</label>
