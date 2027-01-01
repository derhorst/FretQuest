<script lang="ts">
  import {onDestroy} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {rankMatches,type Match} from './matching.ts';
  import {CommunityError,connectCommunity,type CommunityTarget} from './community-client.ts';
  import type {ReportReason} from './community-wire.ts';

  let {target,origin}:{target:CommunityTarget;origin:string}=$props();
  let enabled=$state(false),busy=$state(false),message=$state(''),token=$state(''),proposal=$state('');
  let matches=$state.raw<Match[]>([]),index=$state(0),reason=$state<ReportReason>('timing');
  const current=$derived(matches[index]);
  let pending:AbortController|undefined;
  const member=$derived(/^[a-f0-9]{64}$/.test(token.trim()));

  function disconnect(){
    pending?.abort();
    pending=undefined;
    enabled=busy=false;
    matches=[];
    token=proposal=message='';
  }
  onDestroy(disconnect);

  async function run(task:(service:ReturnType<typeof connectCommunity>)=>Promise<string>){
    if(!enabled||busy)return;
    const controller=pending=new AbortController();
    busy=true;
    message=ui('Connecting…','Verbinde …');
    try{
      const result=await task(connectCommunity(origin,token.trim(),controller.signal));
      if(!controller.signal.aborted)message=result;
    }catch(error){
      if(controller.signal.aborted)return;
      const code=error instanceof CommunityError?error.status:0;
      message=code===401?ui('Check your member key.','Prüfe deinen Mitgliedsschlüssel.'):
        code===413?ui('This marker list is too large.','Diese Markerliste ist zu groß.'):
        code===429?ui('Too many requests. Try again later.','Zu viele Anfragen. Versuche es später erneut.'):
        ui('Community request failed. Your local markers are unchanged.','Anfrage fehlgeschlagen. Deine lokalen Marker bleiben unverändert.');
    }finally{
      if(pending===controller){busy=false;pending=undefined;}
    }
  }

  function search(){
    matches=[];
    index=0;
    void run(async service=>{
      const rows=await service.find(target.profile);
      matches=rankMatches(target.profile,target.bars,rows);
      return matches.length?ui('Review before applying.','Vor der Übernahme prüfen.'):
        ui('No reviewed match for this pair.','Kein geprüfter Vorschlag für dieses Dateipaar.');
    });
  }

  function share(){
    const anchors=target.markers();
    if(!anchors||anchors.length<2){
      message=ui('Finish syncing and set at least two markers first.','Beende die Synchronisation und setze mindestens zwei Marker.');
      return;
    }
    if(!confirm(ui('Submit the two IDs, duration and '+anchors.length+' markers for public review?',
        'Beide Kennungen, Dauer und '+anchors.length+' Marker zur Prüfung und Veröffentlichung einreichen?')))return;
    void run(async service=>{
      proposal=await service.submit({...target.profile,anchors});
      return ui('Submitted for review. Keep the ID to withdraw later.','Zur Prüfung eingereicht. Bewahre die ID zum Zurückziehen auf.');
    });
  }
  function vote(rating:1|-1){
    const id=current.candidate.id;
    void run(async service=>{
      await service.vote(id,rating);
      return ui('Vote saved.','Stimme gespeichert.');
    });
  }
</script>

<details id="communitySync" ontoggle={e=>{if(!e.currentTarget.open)disconnect()}}>
  <summary>{ui('Community sync','Community-Synchronisation')}</summary>
  <p>{ui('Search sends the score hash and recording hash or YouTube ID to','Die Suche sendet den Hash der Partitur und den Aufnahme-Hash oder die YouTube-ID an')} <b>{origin}</b>.
    {ui('These IDs can identify the song. Files and practice history stay on this device.','Diese Kennungen können den Song verraten. Dateien und Übungsverlauf bleiben auf diesem Gerät.')}</p>
  <div class="controls">
    <label><input id="communityConsent" type="checkbox" checked={enabled}
      onchange={e=>{if(e.currentTarget.checked)enabled=true;else disconnect()}}/>
      {ui('Allow for this pair','Für dieses Paar erlauben')}</label>
    <button id="communityFind" disabled={!enabled||busy} onclick={search}>{ui('Find markers','Marker suchen')}</button>
  </div>
  {#if enabled}
    {#if current}
      <div class="controls">
        <select aria-label={ui('Community suggestions','Community-Vorschläge')} bind:value={index} disabled={busy}>
          {#each matches as m,i}
            <option value={i}>{i+1} · {m.anchors.length} {ui('markers','Marker')} · +{m.candidate.votes?.up} / −{m.candidate.votes?.down} · {m.candidate.id.slice(0,8)}</option>
          {/each}
        </select>
        <button id="communityApply" disabled={busy} onclick={()=>{
          if(target.apply(current))message=ui('Markers applied locally.','Marker lokal übernommen.');
          else message=ui('Markers unchanged.','Marker unverändert.');
        }}>{ui('Apply markers','Marker übernehmen')}</button>
      </div>
    {/if}
    <details class="contribute">
      <summary>{ui('Contribute with a member key','Mit Mitgliedsschlüssel beitragen')}</summary>
      <div class="controls">
        <label>{ui('Member key','Mitgliedsschlüssel')}<input type="password" maxlength="64" autocomplete="off" disabled={busy} bind:value={token}/></label>
        <button id="communitySubmit" disabled={!member||busy} onclick={share}>{ui('Submit markers','Marker einreichen')}</button>
        {#if current}
          <button disabled={!member||busy} onclick={()=>vote(1)}>{ui('Helpful','Hilfreich')}</button>
          <button disabled={!member||busy} onclick={()=>vote(-1)}>{ui('Not helpful','Nicht hilfreich')}</button>
          <select aria-label={ui('Reason','Grund')} bind:value={reason}>
            <option value="timing">{ui('Incorrect timing','Falsches Timing')}</option>
            <option value="wrong-recording">{ui('Wrong recording','Falsche Aufnahme')}</option>
            <option value="spam">Spam</option>
          </select>
          <button disabled={!member||busy} onclick={()=>run(async service=>{
            await service.report(current.candidate.id,reason);
            return ui('Report sent.','Meldung gesendet.');
          })}>{ui('Report','Melden')}</button>
        {/if}
      </div>
      <div class="controls">
        <label>{ui('Submission ID','Vorschlags-ID')}<input type="text" maxlength="80" autocomplete="off" disabled={busy} bind:value={proposal}/></label>
        <button disabled={!member||!proposal||busy} onclick={()=>{
          if(confirm(ui('Withdraw this submission?','Diesen Vorschlag zurückziehen?')))void run(async service=>{
            await service.withdraw(proposal);
            matches=matches.filter(m=>m.candidate.id!==proposal);
            index=0;
            proposal='';
            return ui('Submission withdrawn.','Vorschlag zurückgezogen.');
          });
        }}>{ui('Withdraw','Zurückziehen')}</button>
      </div>
    </details>
    <div role="status">{message}</div>
  {/if}
</details>
<style>
  details{padding:10px 0;border-top:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}
  summary{cursor:pointer;font-weight:650}
  .controls{margin-top:9px;flex-wrap:wrap}
  .contribute{margin-top:10px}
  label{flex-wrap:wrap}
  input,select{max-width:100%;min-width:0}
  [role=status]{color:var(--accent)}
  :global(body.practiceRepeat) #communitySync,:global(body[data-mode="rank"]) #communitySync{display:none}
</style>
