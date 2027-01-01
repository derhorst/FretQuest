<script lang="ts">
  import PageHeader from '../shared/PageHeader.svelte';
  import {actions,barHistory,playDisabled,scoreDetails,tuningLabel,trackChoices,selectedTrack,activeStarter,videoLoading,overviewError} from './practice-state.ts';
  import {ui,read,save} from '../progress/profile.ts';
  import {partStats,suggest,validLayout,type Boundary} from './song-parts.ts';
  import type {SongBook} from './song-book.ts';
  import SongReport from './SongReport.svelte';
  let {book}:{book:SongBook}=$props();
  let draft=$state<Boundary[]>([]);
  const leadKey=$derived('lead.'+(book.song.scoreId??book.song.id)+'.'+book.song.track);
  let lead=$state(true);
  $effect(()=>{lead=read(leadKey,read('coachLead',true));});
  const stats=$derived(partStats(book.parts,$barHistory,book.saved.progress));
  const plan=$derived(book.saved.progress.plan);
  const next=$derived(plan??suggest(book.parts,$barHistory,book.saved.progress));
  const recommended=$derived(book.parts.find(p=>p.start===next.start&&p.end===next.end));
  const bar=(i:number)=>$barHistory[i]?.number??'–';
  const range=(start:number,end:number)=>end===start+1?ui('Bar ','Takt ')+bar(start):ui('Bars ','Takte ')+bar(start)+'–'+bar(end-1);
  const time=(seconds:number)=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  function split(i:number){
    const first=draft[i].start;
    const end=draft[i+1]?.start??$barHistory.length;
    draft.splice(i+1,0,{name:ui('Part ','Teil ')+(draft.length+1),start:Math.floor((first+end)/2)});
  }
</script>

<PageHeader title={$scoreDetails.title||$scoreDetails.artist} headingId="songTitle"
  eyebrow={ui('My songs','Meine Songs')} back={$activeStarter?'songs.html#starters':'songs.html'}>
  {#snippet action()}
    <button class="appAction" disabled={!!$videoLoading} onclick={()=> $actions.openPlayer()}>
      {$videoLoading?ui('Loading YouTube…','YouTube wird geladen …'):'▶ '+ui('Play song','Song spielen')}
    </button>
  {/snippet}
  {#if $scoreDetails.title&&$scoreDetails.artist}<p class="artist" translate="no">{$scoreDetails.artist}</p>{/if}
</PageHeader>
<div class="pageBody">
  {#if $overviewError}<p role="alert">{$overviewError}</p>{/if}
  <div class="meta">
    <span>{book.song.tempo} BPM</span><span>{$videoLoading?'–:––':time(book.song.duration)}</span><span>{$tuningLabel}</span>
    {#if $trackChoices.filter(t=>t.playable).length>1}
      <select aria-label={ui('Track','Spur')} value={$selectedTrack} disabled={!!draft.length} onchange={e=>$actions.changeTrack(Number(e.currentTarget.value))}>
        {#each $trackChoices.filter(t=>t.playable) as t}<option value={t.index}>{t.name}</option>{/each}
      </select>
    {:else if $activeStarter}<span>{$trackChoices[0]?.name}</span>{/if}
  </div>
  {#if !draft.length}
    <div class="coach">
      <div>
        <small>{ui('Adaptive trainer','Adaptiver Trainer')}</small>
        <h2>{book.saved.progress.complete?ui('Song mastered','Song gemeistert'):recommended?.name??range(next.start,next.end)}
          {#if plan} · {Math.round(plan.rate*100)}% · {plan.clean}/2{/if}</h2>
        <p>{ui('Two clean passes raise the tempo. Two with errors slow it down. Then play the sections together.',
          'Zwei fehlerfreie Durchgänge erhöhen das Tempo, zwei mit Fehlern senken es. Danach spielst du die Teile zusammen.')}</p>
      </div>
      <button class="primary" disabled={$playDisabled} onclick={()=> $actions.openCoach(lead)}>
        {plan?ui('Resume training','Weiterüben'):ui('Start training','Training starten')} →
      </button>
    </div>
    <label class="lead"><input type="checkbox" bind:checked={lead} onchange={e=>{save(leadKey,e.currentTarget.checked);save('coachLead',e.currentTarget.checked)}}/>
      {ui('Play the preceding bar as an unscored lead-in for loops','Vor Schleifen einen Takt als Vorlauf ohne Wertung spielen')}</label>
  {/if}
  <div class="heading">
    <h2>{ui('Sections','Abschnitte')}</h2>
    {#if !draft.length}
      <button onclick={()=>draft=book.parts.map(({start,name})=>({start,name}))}>{ui('Edit sections','Abschnitte bearbeiten')}</button>
    {/if}
  </div>
  {#if draft.length}
    <p>{ui('Set each starting bar. The next section sets the end. Matching names share progress.',
      'Lege den Starttakt fest. Der nächste Abschnitt bestimmt das Ende. Gleiche Namen teilen ihren Fortschritt.')}</p>
    {#each draft as row,i}
      {let end=$derived(draft[i+1]?.start??$barHistory.length)}
      <div class="edit">
        <input aria-label={ui('Section name','Abschnittsname')+' '+(i+1)} maxlength="80" bind:value={row.name}/>
        <select aria-label={ui('First bar','Starttakt')+' '+(i+1)} disabled={!i} bind:value={row.start}>
          {#each $barHistory.slice(i?draft[i-1].start+1:0,i?end:1) as b,j}
            <option value={(i?draft[i-1].start+1:0)+j}>{ui('Bar ','Takt ')}{b.number} · {time(b.start)}</option>
          {/each}
        </select>
        <button disabled={end-row.start<2} onclick={()=>split(i)}>{ui('Split','Teilen')}</button>
        <button disabled={!i} onclick={()=>draft.splice(i,1)}>{ui('Merge up','Mit vorigem verbinden')}</button>
      </div>
    {/each}
    <div class="save">
      <button onclick={()=>draft=book.automatic.map(p=>({...p}))}>{ui('Restore suggestions','Vorschläge übernehmen')}</button>
      <button onclick={()=>draft=[]}>{ui('Cancel','Abbrechen')}</button>
      <button class="primary" disabled={!validLayout(draft,$barHistory.length)}
        onclick={()=>{$actions.editParts(draft.map(p=>({start:p.start,name:p.name.trim()})));draft=[]}}>{ui('Save sections','Abschnitte speichern')}</button>
    </div>
  {:else}
    <ol>
      {#each stats as {part,best,accuracy,count,learned},i}
        <li>
          <div class="name">
            <small>{time($barHistory[part.start].start)}</small>
            <div><strong>{part.name}{learned?' ✓':''}</strong>
              <p>{range(part.start,part.end)}{count>1?ui(' · shared',' · gemeinsam'):''}</p></div>
          </div>
          <div class="stats">
            {#if accuracy===null}<span>{ui('Not played','Ungespielt')}</span>
            {:else}
              <strong>{accuracy}% {ui('clean','sauber')}</strong>
              <p>{ui('Best tempo','Besttempo')} · {best?best+'%':'—'}</p>
            {/if}
          </div>
          <div class="buttons">
            <button disabled={$playDisabled} aria-label={ui('Play from ','Spielen ab ')+part.name+' · '+(i+1)} onclick={()=> $actions.startPart(part,false,lead)}>▶ {ui('Play','Spielen')}</button>
            <button disabled={$playDisabled} onclick={()=> $actions.startPart(part,true,lead)}>↻ {ui('Loop','Schleife')}</button>
            <button disabled={$playDisabled} onclick={()=> $actions.openCoach(lead,part)}>{ui('Train','Üben')}</button>
          </div>
        </li>
      {/each}
    </ol>
    {#if stats.some(s=>s.count>1)}<p>{ui('Repeated sections share accuracy and best tempo.','Wiederholte Abschnitte teilen sich Trefferquote und Besttempo.')}</p>{/if}
    {#if book.saved.report}<SongReport report={book.saved.report}/>{/if}
  {/if}
  {#if book.unsaved}<p role="alert">{ui('Could not save your progress on this device.','Fortschritt konnte auf diesem Gerät nicht gespeichert werden.')}</p>{/if}

</div>
<style>
  .meta,.coach,.heading,.name,.buttons,.save,.edit,.lead{display:flex;align-items:center;gap:12px}
  .heading,.coach{justify-content:space-between}
  h2,p{margin:0}
  h2{font:var(--section-title);letter-spacing:-.03em;color:inherit;text-transform:none}
  .artist{font-size:18px;margin-top:8px}
  p,.meta,.stats span{color:var(--muted);font-size:14px}
  p{margin-top:4px}
  .meta,.edit,.save{flex-wrap:wrap}
  .meta{gap:7px 21px}
  .meta select{margin-left:auto}
  .coach{background:var(--panel);color:var(--text);border:1px solid var(--line);margin-top:var(--space);padding:var(--space);border-radius:var(--radius);gap:24px}
  .coach small{display:block;color:var(--accent);font-weight:700;letter-spacing:.12em;text-transform:uppercase;margin-bottom:8px}
  .coach p{max-width:59ch;line-height:1.55;color:var(--muted);margin-top:8px}
  button{font-size:14px;white-space:nowrap}
  button.primary{font-size:15px;padding:11px 18px}
  .lead{font-size:14px;margin:12px 0;gap:7px}
  .heading{margin:28px 0 12px}
  ol{padding:0;margin:0 0 12px;border-top:2px solid var(--text)}
  li{padding:15px 0;display:grid;grid-template-columns:1fr .65fr auto;align-items:center;gap:12px;border-bottom:1px solid var(--line)}
  .name small{font-variant-numeric:tabular-nums;color:var(--muted);min-width:42px}
  .name strong{font-size:18px}
  .stats strong{font-size:14px;color:var(--good)}
  .buttons{gap:6px}
  .edit{padding-block:10px;border-bottom:1px solid var(--line);gap:8px}
  .edit input{flex:1;min-width:110px;width:120px;padding:9px;border-radius:5px;border:1px solid var(--line);font:inherit;background:var(--panel);color:inherit}
  .save{justify-content:end;margin-top:18px}
  @media(max-width:690px){
    .coach{align-items:flex-start;flex-direction:column;gap:14px}
    .coach{padding:18px}
    .meta select{margin:0}
    li{grid-template-columns:1fr auto}
    .buttons{grid-column:1/-1}
    .buttons button{flex:1;min-height:40px}
    .stats{text-align:right}
    .name{gap:5px}
    .heading{flex-wrap:wrap}
    .edit input{flex-basis:45%}
  }
</style>
