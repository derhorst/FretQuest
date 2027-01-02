<script lang="ts">
  import {onDestroy} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {rankMatches,type Match} from './matching.ts';
  import {CommunityError,connectCommunity,type CommunityTarget} from './community-client.ts';
  import {clearSession,session} from './community-session.ts';
  import MarkerTimes from './MarkerTimes.svelte';
  import TabLink from './TabLink.svelte';
  import VideoLinks from './VideoLinks.svelte';
  import {scoreDetails} from '../playback/practice-state.ts';
  import ListingFields from './ListingFields.svelte';
  import {publicName} from './community-catalog.ts';
  import TabSourceField from './TabSourceField.svelte';
  import {tabSource} from './tab-source.ts';
  import CommunityAccount from './CommunityAccount.svelte';
  import {timingIssue} from './community-rating.ts';
  import {feedbackText,standingLabel,trustHint} from './community-labels.ts';

  let {target,origin}:{target:CommunityTarget;origin:string}=$props();
  let enabled=$state(false),busy=$state(false),message=$state(''),login=$state(false);
  let matches=$state.raw<Match[]>([]),index=$state(0);
  let link=$state('');
  let publishName=$state(false),name=$state({title:'',artist:''});
  $effect(()=>{if(!$session){link='';publishName=false;}});
  const current=$derived(matches[index]);
  const paceError=ui('Check marker spacing. Each bar must average between 0.1 and 60 seconds between markers.',
    'Prüfe die Markerabstände. Zwischen zwei Markern muss ein Takt im Schnitt 0,1 bis 60 Sekunden dauern.');
  let pending:AbortController|undefined;

  function disconnect(){
    pending?.abort();
    pending=undefined;
    publishName=enabled=busy=false;
    matches=[];
    login=false;
    message=link='';
  }
  onDestroy(disconnect);

  async function run(task:(service:ReturnType<typeof connectCommunity>)=>Promise<string>){
    if(!enabled||busy)return;
    const controller=pending=new AbortController();
    const token=$session?.token??'';
    busy=true;
    message=ui('Connecting…','Verbinde …');
    try{
      const result=await task(connectCommunity(origin,token,controller.signal));
      if(!controller.signal.aborted)message=result;
    }catch(error){
      if(controller.signal.aborted)return;
      const code=error instanceof CommunityError?error.status:0;
      if(code===401&&token){clearSession(token);login=true;}
      message=code===401?ui('Session expired. Sign in again.','Sitzung abgelaufen. Melde dich erneut an.'):
        code===409?ui('Already shared. Edit the name or link in My contributions.','Bereits geteilt. Ändere den Namen oder Link unter Meine Beiträge.'):
        code===422?paceError:
        code===404?ui('This action is unavailable. You cannot vote on your own submissions.',
          'Diese Aktion ist nicht verfügbar. Eigene Beiträge kannst du nicht bewerten.'):
        code===413?ui('This marker list is too large.','Diese Markerliste ist zu groß.'):
        code===429?ui('Too many requests. Try again later.','Zu viele Anfragen. Versuche es später erneut.'):
        ui('Community request failed. Your local markers are unchanged.','Anfrage fehlgeschlagen. Deine lokalen Marker bleiben unverändert.');
    }finally{
      if(pending===controller){busy=false;pending=undefined;}
    }
  }

  async function refresh(service:ReturnType<typeof connectCommunity>,keep?:string){
    const rows=await service.find(target.profile);
    matches=rankMatches(target.profile,target.bars,rows);
    if(!matches.length){
      const linked=await service.linkedRecording(target.profile);
      matches=rankMatches(target.profile,target.bars,linked);
    }
    index=keep?Math.max(0,matches.findIndex(m=>m.candidate.id===keep)):0;
  }
  function search(){
    void run(async service=>{
      await refresh(service);
      return matches.length?ui('Best match selected.','Bester Treffer ausgewählt.'):
        ui('No suggestions for this pair yet.','Noch keine Vorschläge für dieses Dateipaar.');
    });
  }

  function share(){
    const anchors=target.markers();
    const url=tabSource(link.trim());
    if(link.trim()&&!url)return;
    if(!anchors||anchors.length<2){
      message=ui('Finish syncing and set at least two markers first.','Beende die Synchronisation und setze mindestens zwei Marker.');
      return;
    }
    const issue=timingIssue(anchors,target.profile.duration);
    if(issue){
      message=issue==='pace'?paceError:ui('Check the original marker position.','Prüfe die ursprüngliche Markerposition.');
      return;
    }
    const listing=publishName?publicName(name):undefined;
    if(publishName&&!listing)return;
    const label=listing?'\n'+ui('Public song','Öffentlicher Song')+' · '+[listing.title,listing.artist].filter(Boolean).join(' – '):'';
    const source=url?'\n'+ui('Public tab source','Öffentliche Tab-Quelle')+' · '+url:'';
    if(!confirm(ui('Publish the score and recording IDs, musical fingerprints, duration and '+anchors.length+' markers immediately? This replaces your previous suggestion for this pair.',
        'Beide Kennungen, musikalische Fingerabdrücke, Dauer und '+anchors.length+' Marker sofort veröffentlichen? Dies ersetzt deinen bisherigen Vorschlag für dieses Paar.')+label+source))return;
    void run(async service=>{
      const selected=target;
      const print=await selected.fingerprint?.().catch(()=>undefined);
      if(selected!==target)return '';
      await service.submit({...selected.profile,anchors},url,listing,print);
      publishName=false;
      link='';
      matches=[];
      return ui('Published. Track votes in My contributions.','Veröffentlicht. Bewertungen findest du unter Meine Beiträge.');
    });
  }
  function vote(rating:1|-1){
    const id=current.candidate.id;
    void run(async service=>{
      await service.vote(id,rating);
      try{await refresh(service,id);}catch{
        matches=[];
        return ui('Vote saved. Search again to refresh results.','Stimme gespeichert. Starte die Suche erneut, um die Ergebnisse zu aktualisieren.');
      }
      if(!matches.some(m=>m.candidate.id===id))return ui('Vote saved. This suggestion is no longer visible.',
        'Stimme gespeichert. Dieser Vorschlag ist nicht mehr sichtbar.');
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
      {#if current.candidate.recordingId!==target.profile.recordingId}
        <p>{ui('These markers belong to a linked recording with matching duration. Check the first beat.',
          'Diese Marker stammen von einer verknüpften Aufnahme mit passender Länge. Prüfe den ersten Schlag.')}</p>
      {/if}
      <div class="controls">
        <select aria-label={ui('Community suggestions','Community-Vorschläge')} bind:value={index} disabled={busy}>
          {#each matches as m,i}
            <option value={i}>{i===0?ui('Best match','Bester Treffer'):'#'+(i+1)} · {standingLabel[m.candidate.standing!]} · {m.anchors.length} {ui('markers','Marker')} · +{m.candidate.votes?.up} / −{m.candidate.votes?.down}</option>
          {/each}
        </select>
        <button id="communityApply" disabled={busy} onclick={()=>{
          if(target.apply(current))message=ui('Markers applied locally.','Marker lokal übernommen.');
          else message=ui('Markers unchanged.','Marker unverändert.');
        }}>{ui('Apply markers','Marker übernehmen')}</button>
      </div>
      <div class="feedback">
        <strong>{feedbackText(current.candidate.votes!)}</strong>
        {#if $session}
          <button disabled={busy} onclick={()=>vote(1)}>{ui('Helpful','Hilfreich')}</button>
          <button disabled={busy} onclick={()=>vote(-1)}>{ui('Not helpful','Nicht hilfreich')}</button>
        {/if}
      </div>
      <TabLink url={current.candidate.tabUrl}/>
      <VideoLinks ids={current.candidate.videoIds}/>
      <details class="preview">
        <summary>{ui('Marker times','Markerzeiten')}</summary>
        <MarkerTimes anchors={current.anchors}/>
      </details>
      <details>
        <summary>{ui('How votes work','So funktionieren Bewertungen')}</summary>
        <p>{trustHint}</p>
      </details>
    {/if}
    <div class="controls">
      {#if !$session&&!login}
        <button onclick={()=>login=true}>{ui('Sign in to contribute','Zum Mitmachen anmelden')}</button>
      {/if}
      <a href="songs.html#contributions">{ui('My contributions','Meine Beiträge')} →</a>
    </div>
    {#if $session||login}<CommunityAccount disabled={busy}/>{/if}
    {#if $session}
      <label class="controls">
        <input type="checkbox" disabled={busy} checked={publishName} onchange={e=>{
          publishName=e.currentTarget.checked;
          if(publishName)name={...$scoreDetails};
        }}/>
        {ui('Share title and artist in community search','Titel und Interpret für die Community-Suche freigeben')}
      </label>
      {#if publishName}<ListingFields bind:value={name} disabled={busy}/>{/if}
      <TabSourceField bind:value={link} disabled={busy}/>
      <div class="controls">
        <button id="communitySubmit" disabled={busy||publishName&&!publicName(name)||!!link.trim()&&!tabSource(link.trim())} onclick={share}>{ui('Publish markers','Marker veröffentlichen')}</button>
      </div>
    {/if}
    <div role="status">{message}</div>
  {/if}
</details>
<style>
  details{padding:10px 0;border-top:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}
  summary{cursor:pointer;font-weight:650}
  .controls{margin-top:9px;flex-wrap:wrap}
  .feedback{display:flex;flex-wrap:wrap;align-items:center;gap:6px;color:var(--muted);margin:8px 0}
  .feedback strong{color:var(--text)}
  label{flex-wrap:wrap}
  input,select{max-width:100%;min-width:0}
  [role=status]{color:var(--accent)}
  :global(body.practiceRepeat) #communitySync,:global(body[data-mode="rank"]) #communitySync{display:none}
</style>
