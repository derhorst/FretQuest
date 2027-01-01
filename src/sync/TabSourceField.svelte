<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {maxTabUrl,tabSource} from './tab-source.ts';
  let {value=$bindable(''),disabled=false}:{value:string;disabled?:boolean}=$props();
  const invalid=$derived(!!value.trim()&&!tabSource(value.trim()));
</script>
<label>
  {ui('Tab source (optional)','Tab-Quelle (optional)')}
  <input type="url" autocomplete="off" {disabled} bind:value maxlength={maxTabUrl}
    placeholder="https://…" aria-invalid={invalid}/>
  {#if invalid}
    <small role="alert">{ui('Enter a public HTTPS link without credentials.','Gib einen öffentlichen HTTPS-Link ohne Zugangsdaten ein.')}</small>
  {:else}
    <small>{ui('The full link will be public. Only share public pages.','Der vollständige Link wird veröffentlicht. Verlinke nur öffentliche Seiten.')}</small>
  {/if}
</label>
<style>
  label,:global(#syncPanel) label{display:grid;gap:4px;min-width:0;font:600 14px var(--sans)}
  input{width:100%;min-width:0;padding:8px;color:var(--text);background:var(--bg);border-radius:5px;border:1px solid var(--line);font:400 15px var(--sans)}
  small{color:var(--muted);font:400 13px var(--sans)}
  [role=alert]{color:var(--bad)}
</style>
