<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {licenses,validUpload,type Permission,type Project,type License} from '../sync/cloud-wire.ts';
  import type {Song} from './song-store.ts';

  let {song,editions,parent,publish}:{song:Song;editions:Project[];parent?:string;
    publish:(permission:Permission,parts:boolean)=>void}=$props();
  let label=$state(''),credit=$state(''),url=$state(''),confirmed=$state(false),parts=$state(false);
  let license=$state<License|''>(''),revision=$state('');
  const permission=$derived<Permission>({label,credit,url,license:license as License,confirmed,
    revisionOf:revision||undefined,alternativeTo:parent});
  const valid=$derived(validUpload({access:'public',permission}));
</script>
<form onsubmit={e=>{e.preventDefault();if(valid)publish(permission,parts)}}>
  <h3>{parent?ui('Alternative arrangement','Alternatives Arrangement'):ui('Public score','Öffentliche Partitur')}</h3>
  {#if song.publication}
    <p>{ui('Imported credit','Importierte Urheberangabe')} · {song.publication.credit} · {song.publication.license}</p>
  {/if}
  <p>{ui('Anyone can download the original score, including embedded text, credits and metadata. Check the file before sharing.',
    'Alle können die Originalpartitur samt eingebetteten Texten, Urheberangaben und Metadaten herunterladen. Prüfe die Datei vor der Freigabe.')}</p>
  {#if song.backing?.kind==='youtube'}
    <p>YouTube · {song.backing.id} · {ui('Includes sync markers','Inklusive Synchronisationsmarkern')}</p>
  {:else}
    <p>{ui('Score only. Local audio and its markers stay on this device.','Nur Partitur. Lokale Aufnahme und zugehörige Marker bleiben auf diesem Gerät.')}</p>
  {/if}
  {#if !parent&&editions.length}
    <label>{ui('Version','Version')}
      <select bind:value={revision} onchange={()=>confirmed=false}>
        <option value="">{ui('New arrangement','Neues Arrangement')}</option>
        {#each editions as p}
          <option value={p.id}>{ui('Update','Aktualisieren')} · {p.title} · {p.label} · v{p.revision}</option>
        {/each}
      </select>
    </label>
  {/if}
  <div class="grid">
    <label>{ui('Arrangement','Arrangement')}<input bind:value={label} maxlength="80" required placeholder={ui('Acoustic · Beginner','Akustisch · Einstieg')}/></label>
    <label>{ui('Creator / attribution','Urheber / Namensnennung')}<input bind:value={credit} maxlength="200" required/></label>
    <label>{ui('License','Lizenz')}
      <select bind:value={license} onchange={()=>confirmed=false}>
        <option value="">{ui('Choose a license','Lizenz auswählen')}</option>
        {#each licenses as l}<option value={l}>{l}</option>{/each}
      </select>
    </label>
    <label>{ui('Source URL','Quell-URL')}{license==='Public domain'?' *':''}
      <input type="url" placeholder="https://…" maxlength="1024" bind:value={url} required={license==='Public domain'}/>
    </label>
  </div>
  <label class="check"><input type="checkbox" bind:checked={parts}/>{ui('Include my practice sections and their names','Meine Übungsabschnitte mit Namen teilen')}</label>
  <label class="check"><input type="checkbox" bind:checked={confirmed}/>
    {ui('I can distribute the work, arrangement and all included content under the selected terms.',
      'Ich darf Werk, Arrangement und alle enthaltenen Inhalte unter diesen Bedingungen verbreiten.')}</label>
  <button class="appAction" disabled={!valid}>{ui('Publish score','Partitur veröffentlichen')}</button>
</form>
<style>
  form{display:grid;gap:14px;max-width:760px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}
  label{display:grid;gap:6px;min-width:0;font-size:14px}
  .check{display:flex;align-items:flex-start;gap:9px}
  input,select{min-width:0}
  h3,p{margin:0}
  p{color:var(--muted);font-size:14px}
  button{justify-self:start}
</style>
