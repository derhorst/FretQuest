<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {micState,signalQuality} from '../audio/microphone.ts';
  import {tr} from '../i18n/i18n.ts';
  let {toggle,disabled=false}:{toggle:()=>void;disabled?:boolean}=$props();
  const active=$derived($micState==='on');
  const label=$derived(active?tr('Stop microphone'):$micState==='starting'?tr('Starting microphone…'):tr('Enable microphone'));
</script>
{#if active&&($signalQuality==='hot'||$signalQuality==='quiet')}<span class="quality">{$signalQuality==='hot'?ui('Input too loud','Pegel zu hoch'):ui('Low signal','Leises Signal')}</span>{/if}
<button id="mic" type="button" class="micIcon" title={label} aria-label={label} aria-pressed={active}
  aria-busy={$micState==='starting'} {disabled} onclick={toggle}>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="9" y="2" width="6" height="13" rx="3"/>
    <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>
    {#if !active}<path d="m3 3 18 18" stroke="var(--panel)" stroke-width="5"/><path d="m3 3 18 18"/>{/if}
  </svg>
</button>
<style>
  .quality{font-size:12px;color:var(--gold)}
  @media(max-width:900px){
    .quality{position:absolute;right:0;top:calc(100% + 6px);white-space:nowrap;z-index:5;padding:3px 8px;background:var(--panel);border:1px solid var(--line);border-radius:5px;pointer-events:none}
  }
  #mic.micIcon{display:inline-grid;place-items:center;min-width:38px;min-height:38px;padding:6px;border:1px solid var(--line);border-radius:5px;background:var(--panel);color:var(--muted)}
  #mic.micIcon[aria-pressed=true]{color:var(--good);background:var(--tint);border-color:var(--good)}
  #mic.micIcon:hover,#mic.micIcon:focus-visible{border-color:currentColor}
</style>
