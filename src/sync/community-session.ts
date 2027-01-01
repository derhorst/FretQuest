import {get,writable} from 'svelte/store';
import {authorize,challenge,isProvider,randomToken,type Provider,type Session} from './community-account.ts';
import {isHash} from './community-wire.ts';
import {communityOrigin,transport} from './community-client.ts';

export const endpoint=typeof location==='undefined'?'':communityOrigin(location.hostname);
const storageKey='fretted.community.session.'+endpoint;
export function validSession(s:Session){
  return !!s&&isHash(s.token)&&(s.provider==='key'||isProvider(s.provider))&&
    Number.isSafeInteger(s.expiresAt)&&s.expiresAt*1000>Date.now();
}
function readSession():Session|undefined{
  try{
    const saved=JSON.parse(sessionStorage.getItem(storageKey)??'null');
    if(validSession(saved))return saved;
    sessionStorage.removeItem(storageKey);
  }catch{ /* Storage can be disabled. */ }
}

export const session=writable<Session|undefined>();
let expiry:ReturnType<typeof setTimeout>;
function update(value?:Session){
  clearTimeout(expiry);
  session.set(value);
  if(value)expiry=setTimeout(()=>clearSession(value.token),Math.max(0,value.expiresAt*1000-Date.now()));
}
if(endpoint){
  update(readSession());
  window.addEventListener('pageshow',event=>{if(event.persisted)update(readSession());});
}
export function clearSession(token:string){
  if(get(session)?.token!==token)return;
  update();
  try{sessionStorage.removeItem(storageKey);}catch{ /* In-memory only. */ }
}
function remember(result:Session,provider:Session['provider'],signal:AbortSignal){
  if(signal.aborted||!validSession(result)||result.provider!==provider)throw Error('Invalid session');
  const value={token:result.token,provider,expiresAt:result.expiresAt};
  try{sessionStorage.setItem(storageKey,JSON.stringify(value));}catch{ /* In-memory only. */ }
  update(value);
}
export async function signOut(token:string){
  clearSession(token);
  await transport(endpoint,token,new AbortController().signal)('logout',{version:1});
}
export async function signInWithKey(key:string,signal:AbortSignal){
  remember(await transport(endpoint,key,signal)('key',{version:1}),'key',signal);
}

// The parent tab keeps the PKCE verifier. The callback page receives only a
// single-use authorization code and can reply even if the provider removes opener.
export function checkLoginUrl(provider:Provider,state:string,url:string,pkce:string,redirect:string){
  const destination=new URL(url);
  const params=destination.searchParams;
  if(!isHash(state)||destination.origin+destination.pathname!==authorize[provider]||
    destination.username||destination.password||destination.hash||
    params.get('state')!==state||params.get('code_challenge')!==pkce||
    params.get('code_challenge_method')!=='S256'||params.get('redirect_uri')!==redirect)
    throw Error('Invalid sign-in destination');
  return destination.href;
}

export async function signIn(provider:Provider,signal:AbortSignal){
  const popup=window.open('about:blank','_blank','popup,width=560,height=720');
  if(!popup)throw Error('blocked');
  popup.opener=null;
  let channel:BroadcastChannel|undefined;
  try{
    const verifier=randomToken(),pkce=await challenge(verifier);
    const send=transport(endpoint,'',signal);
    const {state,url}=await send('login',{version:1,provider,challenge:pkce});
    signal.throwIfAborted();
    const redirect=new URL('oauth-'+provider+'.html',location.href).href;
    const destination=checkLoginUrl(provider,state,url,pkce,redirect);
    channel=new BroadcastChannel('fretted.login.'+state);
    const code=await new Promise<string>((resolve,reject)=>{
      const timeout=window.setTimeout(()=>reject(Error('expired')),300000);
      const finish=(code?:string)=>{
        clearTimeout(timeout);
        if(code)resolve(code);
        else reject(Error('cancelled'));
      };
      signal.addEventListener('abort',()=>finish(),{once:true});
      channel!.onmessage=({data})=>{
        if(data?.state===state&&data.provider===provider)finish(data.code);
      };
      popup.location.replace(destination);
    });
    remember(await send('exchange',{version:1,provider,code,state,verifier}),provider,signal);
  }finally{
    channel?.close();
    if(!popup.closed)popup.close();
  }
}
