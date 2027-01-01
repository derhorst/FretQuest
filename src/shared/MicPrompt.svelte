<script lang="ts">
  import {micState,micHelp} from '../audio/microphone.ts';
  import {ui} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {tuningOffer} from '../audio/tuner.ts';
  let {required=false,compact=false}:{required?:boolean;compact?:boolean}=$props();
  let dismissed=$state(false);
  let waiting=$state(false);
  const needsSetup=$derived($micState==='device');
  const text=$derived(micHelp[$micState]??(required?
    ui('Use your mic to start this exercise.','Aktiviere dein Mikrofon für diese Übung.'):
    ui('Use your mic for live feedback.','Aktiviere dein Mikrofon für Live-Feedback.')));
  $effect(()=>{
    dismissed=false;
    waiting=false;
    if($micState==='starting'||$micState==='gesture'){
      const id=setTimeout(()=>waiting=true, $micState==='gesture'?400:1800);
      return ()=>clearTimeout(id);
    }
  });
  const action=$derived(needsSetup?tr('Settings'):micHelp[$micState]?ui('Retry','Erneut versuchen'):
    compact?ui('Enable mic','Mikro an'):ui('Enable','Aktivieren'));
  function retry(){
    document.querySelector<HTMLButtonElement>(needsSetup?'.shell .gear':'#mic')?.click();
  }
</script>
{#if !$tuningOffer&&!dismissed&&$micState!=='on'&&(waiting||($micState!=='starting'&&$micState!=='gesture'))}
  <div class={{micPrompt:true,compact}}>
    <span role="status">{text}</span>
    {#if $micState!=='starting'&&$micState!=='insecure'}
      <button class="connect" title={text} onclick={retry}>{action}</button>
    {/if}
    {#if !required}<button class="dismiss" aria-label={tr('Close')} onclick={()=>dismissed=true}>×</button>{/if}
  </div>
{/if}
<style>
  .micPrompt{display:flex;align-items:center;justify-content:center;gap:8px;margin:6px auto 10px;max-width:820px;padding:6px 10px;border:1px solid var(--line);border-radius:5px;background:var(--tint);color:var(--text);font:500 14px/1.3 var(--sans);text-align:left}
  .micPrompt button{font:600 13px/1.2 var(--sans);border:none;border-radius:8px;padding:8px 11px;cursor:pointer}
  .micPrompt .connect{background:var(--brass);color:var(--black);margin-left:auto}
  .micPrompt .dismiss{background:transparent;color:var(--muted);font-size:20px;padding:4px 8px}
  .micPrompt button:hover{outline:1px solid var(--accent)}
  @media(max-width:600px){
    .micPrompt{font-size:12px;gap:4px;padding:4px 6px}
    .micPrompt button{font-size:12px;padding:7px 8px}
  }
  .compact{margin:0;padding:0;border:0;background:transparent;gap:4px}
  @media(max-width:740px){
    .compact:has(.connect) span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    .compact button{padding-inline:6px}
  }
</style>
