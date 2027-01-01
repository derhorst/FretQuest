<script lang="ts">
  import {onDestroy} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {isHash} from './community-wire.ts';
  import {providers,type Provider} from './community-account.ts';
  import {CommunityError,transport} from './community-client.ts';
  import {endpoint,session,signIn,signInWithKey,signOut} from './community-session.ts';

  let {disabled=false,githubOnly=false}:{disabled?:boolean;githubOnly?:boolean}=$props();
  const names={github:'GitHub',google:'Google',key:ui('Member key','Mitgliedsschlüssel')};
  let active=$state<Provider[]>([]),loading=$state(false),failed=$state(false),retry=$state(0);
  let message=$state(''),key=$state(''),pending=$state.raw<AbortController>();
  $effect(()=>{
    if($session)return;
    const controller=new AbortController();
    const {signal}=controller;
    retry;
    loading=true;
    failed=false;
    active=[];
    void transport(endpoint,'',signal)('providers',{version:1}).then(result=>{
      if(!signal.aborted)active=providers.filter(p=>result.includes(p));
    }).catch(()=>{if(!signal.aborted)failed=true;}).finally(()=>{if(!signal.aborted)loading=false;});
    return ()=>controller.abort();
  });
  function cancel(){
    pending?.abort();
    pending=undefined;
    message=key='';
  }
  onDestroy(cancel);

  async function login(method:Provider|'key'){
    if(pending||disabled)return;
    const controller=pending=new AbortController();
    message=method==='key'?ui('Signing in…','Anmeldung läuft …'):
      ui('Continue in the sign-in window.','Schließe die Anmeldung im neuen Fenster ab.');
    try{
      if(method==='key')await signInWithKey(key.trim(),controller.signal);
      else await signIn(method,controller.signal);
      message='';
    }catch(error){
      if(controller.signal.aborted)return;
      const reason=error instanceof Error?error.message:'';
      message=reason==='blocked'?ui('Allow pop-ups to sign in.','Erlaube Pop-ups für die Anmeldung.'):
        reason==='cancelled'?ui('Sign-in cancelled.','Anmeldung abgebrochen.'):
        error instanceof CommunityError&&error.status===429?ui('Too many requests. Try again later.','Zu viele Anfragen. Versuche es später erneut.'):
        method==='key'&&error instanceof CommunityError&&error.status===401?ui('Check your member key.','Prüfe deinen Mitgliedsschlüssel.'):
        ui('Sign-in failed. Please try again.','Anmeldung fehlgeschlagen. Versuche es erneut.');
    }finally{
      if(pending===controller){pending=undefined;key='';}
    }
  }

  async function logout(){
    const token=$session?.token;
    if(!token)return;
    message='';
    try{await signOut(token);}
    catch{message=ui('Signed out here. The server session could not be revoked.','Lokal abgemeldet. Die Serversitzung konnte nicht beendet werden.');}
  }
</script>

{#if $session}
  <div class="account">
    <strong>{ui('Signed in with','Angemeldet mit')} {names[$session.provider]}</strong>
    <button disabled={disabled||!!pending} onclick={logout}>{ui('Sign out','Abmelden')}</button>
  </div>
{:else}
  <div class="account">
    {#each providers.filter(provider=>!githubOnly||provider==='github') as provider}
      <button class="provider" disabled={disabled||!!pending||!active.includes(provider)} onclick={()=>login(provider)}>
        {ui('Continue with','Weiter mit')} {names[provider]}
      </button>
    {/each}
    {#if pending}<button onclick={cancel}>{ui('Cancel','Abbrechen')}</button>{/if}
  </div>
  {#if loading}
    <p>{ui('Checking sign-in options…','Anmeldemöglichkeiten werden geladen …')}</p>
  {:else if failed}
    <p>{ui('Community service unavailable.','Community-Dienst nicht erreichbar.')} <button onclick={()=>retry++}>{ui('Retry','Erneut versuchen')}</button></p>
  {:else if githubOnly&&!active.includes('github')}
    <p>{ui('GitHub sign-in is not configured for this service.','Für diesen Dienst ist die GitHub-Anmeldung noch nicht eingerichtet.')}</p>
  {:else if !active.length}
    <p>{ui('GitHub and Google sign-in have not been configured yet.','Die Anmeldung mit GitHub und Google ist noch nicht eingerichtet.')}</p>
  {:else if !githubOnly}
    <p>{ui('Use the same provider each time. GitHub and Google have separate contributions.',
      'Nutze immer denselben Anbieter. Beiträge von GitHub und Google bleiben getrennt.')}</p>
  {/if}
  {#if !githubOnly}
  <details ontoggle={e=>{if(!e.currentTarget.open)key=''}}>
    <summary>{ui('Use a member key','Mitgliedsschlüssel verwenden')}</summary>
    <form class="account" onsubmit={e=>{e.preventDefault();if(isHash(key.trim()))void login('key')}}>
      <input type="password" maxlength="64" autocomplete="off" disabled={!!pending||disabled}
        aria-label={names.key} placeholder={names.key} bind:value={key}/>
      <button type="submit" disabled={!isHash(key.trim())||!!pending||disabled}>{ui('Sign in','Anmelden')}</button>
    </form>
  </details>
  {/if}
{/if}
{#if message}<p role="status">{message}</p>{/if}

<style>
  .account{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0}
  .provider{font-weight:650;padding:9px 16px}
  input{min-width:0;max-width:100%;padding:8px;border:1px solid var(--line);border-radius:5px;color:var(--text);background:var(--bg)}
  p,summary{font-size:14px;color:var(--muted);margin:8px 0}
  summary{cursor:pointer;width:fit-content}
  summary:hover,[role=status]{color:var(--accent)}
</style>
