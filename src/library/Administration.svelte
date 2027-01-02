<script lang="ts">
  import PageHeader from '../shared/PageHeader.svelte';
  import {onDestroy,untrack} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import CommunityAccount from '../sync/CommunityAccount.svelte';
  import {session,endpoint,clearSession} from '../sync/community-session.ts';
  import {transport,CommunityError} from '../sync/community-client.ts';
  import {adminViews,reasonLimit,searchLimit,type AdminAction,type AdminView,
    type AdminPage,type ProposalRow} from '../sync/admin-types.ts';
  import TabLink from '../sync/TabLink.svelte';
  import VideoLinks from '../sync/VideoLinks.svelte';

  const views={
    contributions:ui('Contributions','Beiträge'),
    members:ui('Members','Mitglieder'),
    history:ui('Activity log','Änderungsprotokoll')
  };
  const labels={
    remove:ui('Remove contribution','Beitrag entfernen'),
    restore:ui('Restore contribution','Beitrag wiederherstellen'),
    block:ui('Block member','Mitglied sperren'),
    unblock:ui('Unblock member','Mitglied entsperren'),
    invite:ui('Invite member','Mitglied einladen')
  };
  const status:Record<ProposalRow['state'],string>={
    published:ui('Published','Veröffentlicht'),removed:ui('Removed','Entfernt'),
    blocked:ui('Member blocked','Mitglied gesperrt'),low:ui('Hidden by votes','Durch Bewertungen ausgeblendet')
  };
  const prompt={
    remove:ui('This hides the markers, tab source and related videos from searches.',
      'Marker, Tab-Quelle und verknüpfte Videos verschwinden aus der Suche.'),
    restore:ui('The contribution will follow the usual visibility and voting rules again.',
      'Für diesen Beitrag gelten wieder die normalen Sichtbarkeits- und Bewertungsregeln.'),
    block:ui('Ends all sessions and hides this member’s contributions. You can lift the block later.',
      'Beendet alle Sitzungen und blendet die Beiträge dieses Mitglieds aus. Du kannst die Sperre später aufheben.'),
    unblock:ui('This member can sign in again. Removed contributions stay removed.',
      'Dieses Mitglied kann sich wieder anmelden. Entfernte Beiträge bleiben entfernt.')
  };
  const placeholders={
    contributions:ui('Contribution, member, file ID, video or tab URL','Beitrag, Mitglied, Datei-ID, Video oder Tab-URL'),
    members:ui('Member ID','Mitglieds-ID'),history:ui('ID or reason','ID oder Grund')
  };
  const dates=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short'});
  const short=(id:string)=>id.length>14?id.slice(0,10)+'…':id;
  let view=$state<AdminView>('contributions'),page=$state(0),query=$state(''),input=$state('');
  let result=$state.raw<AdminPage>(),busy=$state(false),message=$state(''),denied=$state(false);
  let change=$state.raw<{id:string;action:AdminAction}>(),reason=$state('');
  let dialog:HTMLDialogElement;
  let pending:AbortController|undefined,expiry:number|undefined;

  function reset(){
    pending?.abort();
    pending=undefined;
    clearTimeout(expiry);
    result=change=undefined;
    busy=denied=false;
    message=input=query=reason='';
    dialog?.close();
  }
  function restrict(){
    reset();
    denied=true;
  }
  onDestroy(reset);
  $effect(()=>{
    const token=$session?.token;
    reset();
    if(token)untrack(()=>void load(token,'contributions','',0));
  });

  async function load(token:string,next:AdminView,filter:string,offset:number,edit?:{id:string;action:AdminAction;reason:string}){
    if(busy)return;
    const controller=pending=new AbortController();
    const send=transport(endpoint,token,controller.signal);
    busy=true;
    message='';
    let saved=false;
    try{
      if(edit){
        if(await send('admin-change',{version:1,...edit})!==true)throw Error('Rejected');
        saved=true;
      }
      const data:AdminPage=await send('admin-list',{version:1,view:next,query:filter,page:offset});
      if(controller.signal.aborted)return;
      if(!Array.isArray(data?.items)||!Number.isSafeInteger(data.until))throw Error('Invalid response');
      clearTimeout(expiry);
      expiry=window.setTimeout(restrict,Math.max(0,data.until*1000-Date.now()));
      result=data;
      view=next;query=input=filter;page=offset;
      if(saved)message=ui('Change saved and logged.','Änderung gespeichert und protokolliert.');
    }catch(error){
      if(controller.signal.aborted)return;
      const code=error instanceof CommunityError?error.status:0;
      if(code===401){clearSession(token);return;}
      if(code===403){restrict();return;}
      if(saved)result=undefined;
      message=saved?ui('Change saved. Refresh the list.','Änderung gespeichert. Liste aktualisieren.'):
        code===409?ui('The entry has changed or the action is unavailable. Refresh the list.',
          'Der Eintrag hat sich geändert oder die Aktion ist nicht verfügbar. Aktualisiere die Liste.'):
        code===429?ui('Too many requests. Try again later.','Zu viele Anfragen. Versuche es später erneut.'):
        ui('Request failed. Refresh to check the current status.','Anfrage fehlgeschlagen. Aktualisiere die Ansicht, um den Stand zu prüfen.');
    }finally{
      if(controller===pending){pending=undefined;busy=false;}
    }
  }
  function show(next=view,filter=query,offset=page){
    if($session)void load($session.token,next,filter,offset);
  }
  function ask(action:AdminAction,id:string){
    reason='';
    change={action,id};
    dialog.showModal();
  }
  function confirmChange(event:SubmitEvent){
    event.preventDefault();
    if(!$session||busy||!change||!reason.trim())return;
    dialog.close();
    void load($session.token,view,query,page,{...change,reason:reason.trim()});
  }
</script>

<svelte:window onpageshow={e=>{if(e.persisted&&result&&Date.now()>=result.until*1000)restrict()}}/>
<PageHeader title={ui('Administration','Verwaltung')} eyebrow={ui('My contributions','Meine Beiträge')} back="#contributions"/>
<div class="pageBody">
<div class="line heading">
  <CommunityAccount githubOnly disabled={busy}/>
</div>
{#if !$session||denied}
  <p>{denied?ui('Access denied or admin access expired. Sign out and sign in again with the authorized GitHub account.',
    'Kein Zugriff oder Admin-Zeit abgelaufen. Melde dich ab und mit dem berechtigten GitHub-Konto wieder an.'):
    ui('Sign in with the authorized GitHub account.','Melde dich mit dem berechtigten GitHub-Konto an.')}</p>
{:else}
  {#if result}
    {#if result.storage}
      {let usage=$derived(result.storage)}
      <section class="storage" aria-label={ui('Global storage limits','Globale Speichergrenzen')}>
        <div class="line heading">
          <strong>R2 · {usage.active?ui('Global usage','Gesamtverbrauch'):ui('Storage inactive','Speicher inaktiv')}</strong>
          <small>{ui('Request limits reset at 00:00 UTC','Anfragelimits werden um 00:00 UTC zurückgesetzt')}</small>
        </div>
        <div class="meters">
          {#each [
            {label:ui('Storage incl. reservations','Speicher inkl. Reservierungen'),used:usage.bytes,limit:usage.capacity},
            {label:'Uploads',used:usage.uploads,limit:usage.uploadLimit},
            {label:'Downloads',used:usage.downloads,limit:usage.downloadLimit}
          ] as {label,used,limit},i}
            <div class={{danger:used>=limit}}>
              <b>{label}</b>
              <progress aria-label={label} value={used} max={Math.max(1,limit)}></progress>
              <small>{i===0?((used/1e9).toFixed(3)+' / '+(limit/1e9)+' GB'):(used+' / '+limit)}
                · {Math.floor(100*Math.max(0,limit-used)/Math.max(1,limit))}% {ui('left','frei')}</small>
            </div>
          {/each}
        </div>
      </section>
    {/if}
    <nav class="sectionTabs" aria-label={ui('Administration','Verwaltung')}>
      <a href="#cloud">{ui('Score reports','Partiturmeldungen')} →</a>
      {#each adminViews as section}
        <button disabled={busy} aria-pressed={section===view} onclick={()=>show(section,'',0)}>{views[section]}</button>
      {/each}
    </nav>
    <form class="line tools" onsubmit={e=>{e.preventDefault();show(view,input.trim(),0)}}>
      <input type="search" bind:value={input} maxlength={searchLimit} disabled={busy} placeholder={placeholders[view]} aria-label={placeholders[view]}/>
      <button disabled={busy}>{ui('Search','Suchen')}</button>
      {#if query}<button type="button" disabled={busy} onclick={()=>show(view,'',0)}>{ui('Clear','Zurücksetzen')}</button>{/if}
      <button type="button" disabled={busy} onclick={()=>show()}>{ui('Refresh','Aktualisieren')}</button>
    </form>
  {/if}
  <p role="status">{busy?ui('Loading…','Laden …'):message}</p>
  {#if !result&&!busy}<button onclick={()=>show()}>{ui('Retry','Erneut versuchen')}</button>{/if}
  {#if result}
    <section aria-label={views[view]} aria-busy={busy}>
      {#each result.items as row}
        <article>
          {#if 'scoreId' in row}
            <div class="info">
              <strong>{status[row.state]} · {dates.format(row.createdAt*1000)}</strong>
              <div>{row.markers} {ui('markers','Marker')} · +{row.up} / −{row.down}</div>
              <TabLink url={row.tabUrl}/>
              <VideoLinks ids={row.videoIds}/>
              <button class="link" disabled={busy} onclick={()=>show('members',row.author,0)}>{ui('Member','Mitglied')} {short(row.author)} →</button>
              <details>
                <summary>{ui('Identifiers','Kennungen')}</summary>
                <div>ID · {row.id}</div>
                <div>{ui('Score','Partitur')} · {row.scoreId}</div>
                <div>{ui('Recording','Aufnahme')} · {row.recordingId}</div>
              </details>
            </div>
            {#if row.state==='removed'}
              <button disabled={busy} onclick={()=>ask('restore',row.id)}>{labels.restore}</button>
            {:else}
              <button class="danger" disabled={busy} onclick={()=>ask('remove',row.id)}>{labels.remove}</button>
            {/if}
          {:else if 'blocked' in row}
            <div class="info">
              <strong>{row.self?ui('Your account','Dein Konto'):row.blocked?ui('Blocked','Gesperrt'):ui('Active','Aktiv')}</strong>
              <div>{row.id}</div>
              <button class="link" disabled={busy} onclick={()=>show('contributions',row.id,0)}>{views.contributions} · {row.count} →</button>
            </div>
            {#if !row.self}
              <button class={{danger:!row.blocked}} disabled={busy} onclick={()=>ask(row.blocked?'unblock':'block',row.id)}>{row.blocked?labels.unblock:labels.block}</button>
            {/if}
          {:else}
            <div class="info">
              <strong>{labels[row.action]} · {dates.format(row.createdAt*1000)}</strong>
              <div>{row.reason}</div>
              <div>{ui('Target','Ziel')} · {row.target}</div>
              <div>{ui('By','Von')} · {row.actor}</div>
            </div>
          {/if}
        </article>
      {:else}
        <p>{ui('No entries found.','Keine Einträge gefunden.')}</p>
      {/each}
    </section>
    <div class="line pages">
      <button disabled={busy||!page} onclick={()=>show(view,query,page-1)}>← {ui('Previous','Zurück')}</button>
      <span>{ui('Page','Seite')} {page+1}</span>
      <button disabled={busy||!result.more} onclick={()=>show(view,query,page+1)}>{ui('Next','Weiter')} →</button>
    </div>
  {/if}
{/if}
</div>
<dialog class="menu" bind:this={dialog} aria-labelledby="changeTitle">
  <form onsubmit={confirmChange}>
    <h2 id="changeTitle">{change?labels[change.action]:''}</h2>
    <strong>{change?.id}</strong>
    <p>{change?prompt[change.action]:''}</p>
    <label>{ui('Reason for the activity log','Grund für das Änderungsprotokoll')}
      <input required maxlength={reasonLimit} bind:value={reason} autocomplete="off"/>
    </label>
    <div class="line pages">
      <button type="button" class="cancel" onclick={()=>dialog.close()}>{ui('Cancel','Abbrechen')}</button>
      <button disabled={busy||!reason.trim()}>{change?labels[change.action]:''}</button>
    </div>
  </form>
</dialog>

<style>
  .line,article{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .heading,article,.pages{justify-content:space-between}
  .link,summary{color:var(--accent);font-weight:650;cursor:pointer}
  .link{padding:5px 0;border:0;background:transparent}
  input{box-sizing:border-box;min-width:0;font:400 16px var(--sans);color:var(--text);background:var(--panel);border:1px solid var(--line);padding:9px;border-radius:5px}
  .tools input{flex:1 1 270px}
  section{border:1px solid var(--line);border-radius:8px;background:var(--panel);padding:0 16px}
  article{padding:16px 0;gap:12px}
  article+article{border-top:1px solid var(--line)}
  .info{min-width:0;flex:1 1 280px;line-height:1.55;font-size:14px;color:var(--muted)}
  strong{color:var(--text)}
  .info,dialog{overflow-wrap:anywhere}
  .storage{padding:14px 16px;margin-block:16px;background:var(--panel)}
  .meters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));gap:16px;margin-top:12px}
  .meters div{display:grid;gap:6px;min-width:0;font-size:14px}
  .meters progress{width:100%;height:8px;accent-color:var(--accent)}
  .danger{color:var(--bad)}
  .pages{margin-top:16px}
  .menu form{width:100%;float:none}
  .menu input{display:block;width:100%;margin-top:6px}
  .menu form button.cancel{background:transparent;color:inherit}
</style>
