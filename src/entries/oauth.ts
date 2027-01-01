import {isHash} from '../sync/community-wire.ts';

const params=new URLSearchParams(location.search);
history.replaceState(null,'',location.pathname);
const state=params.get('state');
const provider=location.pathname.endsWith('/oauth-github.html')?'github':'google';
if(navigator.language.startsWith('de')){
  document.documentElement.lang='de';
  document.title='Fretted · Anmeldung';
  document.querySelector('p')!.textContent='Zurück zu Fretted, um die Anmeldung abzuschließen. Du kannst dieses Fenster schließen.';
}
if(isHash(state)){
  const channel=new BroadcastChannel('fretted.login.'+state);
  channel.postMessage({state,provider,code:params.has('error')?null:params.get('code')});
  channel.close();
  window.close();
}
