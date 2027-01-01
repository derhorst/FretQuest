<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {publicName,type Listing} from './community-catalog.ts';
  let {value=$bindable(),disabled=false}:{value:Listing;disabled?:boolean}=$props();
</script>

<div class="listing">
  <label>{ui('Public title','Öffentlicher Titel')}
    <input type="text" maxlength="200" bind:value={value.title} {disabled} required/>
  </label>
  <label>{ui('Artist (optional)','Interpret (optional)')}
    <input type="text" maxlength="200" bind:value={value.artist} {disabled}/>
  </label>
  {#if !publicName(value)}
    <small role="alert">{ui('Enter a title to share.','Gib einen Titel zum Veröffentlichen ein.')}</small>
  {:else}
    <small>{ui('Anyone can search for this song by title and artist.','Jeder kann diesen Song über Titel und Interpret finden.')}</small>
  {/if}
</div>
<style>
  .listing{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:8px;margin:10px 0}
  label,:global(#syncPanel) .listing label{display:grid;gap:4px;min-width:0;font:600 14px var(--sans)}
  input{box-sizing:border-box;width:100%;min-width:0;padding:8px;color:var(--text);background:var(--bg);border-radius:5px;border:1px solid var(--line);font:400 15px var(--sans)}
  small{grid-column:1/-1;color:var(--muted);font:400 13px var(--sans)}
  [role=alert]{color:var(--bad)}
</style>
