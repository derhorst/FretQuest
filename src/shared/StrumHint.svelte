<script lang="ts">
  import {strumHint} from '../audio/strum-next.ts';
  import {ui} from '../progress/profile.ts';
</script>
{#if $strumHint}
  {let phase=$derived($strumHint.phase)}
  {let armed=$derived(phase==='ready'||phase==='checking')}
  <div class={['strumHint',phase]}>
    <div class="steps" aria-hidden="true">
      <div class={['mute',{done:armed}]}>
        <strong>{armed?'✓ ':''}{ui('Mute','Abdämpfen')}</strong>
        <div class="track"><div style:transform={'scaleX('+$strumHint.progress+')'}></div></div>
      </div>
      <span>→</span>
      <div class={['stroke',{done:armed}]}>
        <svg viewBox="0 0 42 28" width="42" height="28" fill="none" stroke="currentColor">
          {#each [0,1,2,3,4,5] as i}
            <path d={'M'+(6+6*i)+' 2v24'} stroke-width={2.25-i*.26}/>
          {/each}
          <path class="pick" d="M1 14h35m-6-5 6 5-6 5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <strong>{ui('Strum','Anschlagen')}</strong>
      </div>
    </div>
    <div role="status">{phase==='checking'?ui('Listening for a chord…','Akkord wird geprüft …'):
      phase==='ready'?ui('Strum several strings to continue.','Jetzt über mehrere Saiten streichen.'):
      phase==='hot'?ui('High input level. Mute, then strum more gently.','Hoher Pegel. Kurz abdämpfen, dann sanfter anschlagen.'):
      phase==='missed'?ui('No chord detected. Mute and try again.','Kein Akkord erkannt. Kurz abdämpfen und erneut versuchen.'):
      ui('Mute briefly to continue with your guitar.','Kurz abdämpfen, um mit der Gitarre weiterzugehen.')}</div>
  </div>
{/if}
<style>
  .strumHint{flex:1 0 100%;text-align:center;font-size:14px;color:var(--muted);line-height:1.35}
  .steps,.stroke{display:flex;align-items:center;justify-content:center;gap:8px}
  .steps{gap:16px;margin-bottom:5px}
  .mute{width:98px;color:var(--text)}
  .track{height:5px;overflow:hidden;border-radius:4px;background:var(--line);margin-top:4px}
  .track div{height:100%;background:var(--good);transform-origin:left}
  .done,.ready [role=status]{color:var(--good)}
  .missed [role=status],.hot [role=status]{color:var(--bad)}
  @media(max-width:520px){[role=status]{min-height:2.7em}}
  .pick{opacity:0}
  .done svg{stroke:var(--muted)}
  .done .pick{opacity:1;stroke:var(--good)}
  @media(prefers-reduced-motion:no-preference){
    :global(html:not(.noMotion)) .ready .pick{animation:sweep 1.5s ease-in-out infinite}
    @keyframes sweep{0%{transform:translateX(-34px);opacity:0}25%,80%{opacity:1}55%,100%{transform:translateX(1px)}100%{opacity:0}}
  }
</style>
