import {CommunityError} from '../sync/community-client.ts';
import {endpoint,clearSession} from '../sync/community-session.ts';
import {isHash,readJson,validId} from '../sync/community-wire.ts';
import {maxProject,uploadBody,type Upload,type Project,type CloudPage} from '../sync/cloud-wire.ts';
import {ui} from '../progress/profile.ts';
import {fileId} from './file-id.ts';

class DailyLimit extends CommunityError {
  action:'uploads'|'downloads';
  constructor(action:'uploads'|'downloads'){super(429);this.action=action;}
}

export function cloudError(error:unknown){
  if(error instanceof DailyLimit)return error.action==='uploads'
    ?ui('The daily upload limit has been reached. Uploads resume at 00:00 UTC.','Das tägliche Upload-Limit ist erreicht. Uploads sind ab 00:00 UTC wieder möglich.')
    :ui('The daily download limit has been reached. Downloads resume at 00:00 UTC.','Das tägliche Download-Limit ist erreicht. Downloads sind ab 00:00 UTC wieder möglich.');
  if(error instanceof CommunityError){
    switch(error.status){
      case 401:return ui('Sign in again.','Bitte erneut anmelden.');
      case 403:return ui('This action is unavailable for this account.','Für dieses Konto ist die Aktion nicht verfügbar.');
      case 404:return ui('Project or cloud service unavailable.','Projekt oder Cloud-Dienst nicht verfügbar.');
      case 409:return ui('Another version exists or storage is full. Refresh and check your copies.','Andere Version vorhanden oder Speicher voll. Aktualisiere und prüfe deine Kopien.');
      case 413:return ui('Maximum 4 MiB per score and 24 MiB per project.','Maximal 4 MiB pro Partitur und 24 MiB pro Projekt.');
      case 429:return ui('Rate limit reached. Retry in a minute.','Zu viele Anfragen. Versuche es in einer Minute erneut.');
      case 507:return ui('Shared storage is full. Local songs and existing downloads are still available.',
        'Der gemeinsame Speicher ist voll. Lokale Songs und bisherige Downloads bleiben verfügbar.');
      case 501:return ui('Score storage is not enabled on this server. Tab links and sync markers are available in Community.',
        'Der Partiturspeicher ist auf diesem Server noch nicht aktiviert. Tab-Links und Synchronisationsmarker findest du unter Community.');
      case 400:return ui('Check the project, credit and license details.','Prüfe Projekt, Urheber- und Lizenzangaben.');
    }
  }
  return ui('Could not complete the transfer. Check the connection and project.','Übertragung fehlgeschlagen. Prüfe Verbindung und Projekt.');
}

export function cloud(token:string,signal:AbortSignal){
  async function send(action:string,body:object){
    signal.throwIfAborted();
    if(!endpoint||token&&!isHash(token))throw new CommunityError(401);
    const binary=body instanceof Blob;
    const response=await fetch(endpoint+'/v1/cloud-'+action,{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal,AbortSignal.timeout(60000)]),
      headers:{'Content-Type':binary?'application/octet-stream':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      body:binary?body:JSON.stringify({version:1,...body})
    });
    if(!response.ok){
      if(response.status===401&&token)clearSession(token);
      if(response.status===429){
        const result=await readJson(response,512).catch(()=>null);
        if(result?.limit==='uploads'||result?.limit==='downloads')throw new DailyLimit(result.limit);
      }
      throw new CommunityError(response.status);
    }
    return response;
  }
  async function request(action:string,data:object={}){
    return readJson(await send(action,data),256*1024);
  }
  return {request,signal,
    async list(mine:boolean,page=0,query='',family?:string):Promise<CloudPage>{
      const result=await request(mine?'mine':'search',{query,page,family});
      if(!Array.isArray(result?.items)||result.items.length>20||result.items.some((p:Project)=>
        !validId(p.id)||!isHash(p.score)||!isHash(p.digest)||!Number.isInteger(p.bytes)||p.bytes<=0||p.bytes>maxProject||
        (!mine&&!p.public)))throw Error('Invalid project list');
      return result;
    },
    async upload(blob:Blob,options:Upload):Promise<{id:string;digest:string}>{
      if(blob.size>maxProject)throw new CommunityError(413);
      const saved=await request('upload',uploadBody(blob,options));
      if(!validId(saved?.id)||!isHash(saved?.digest))throw Error('Invalid project ID');
      return saved;
    },
    async download({id,digest,bytes}:Project){
      const blob=await (await send('get',{id,digest})).blob();
      if(blob.size!==bytes||await fileId(await blob.arrayBuffer())!==digest)throw Error('Invalid project bytes');
      signal.throwIfAborted();
      return blob;
    }
  };
}
export type Cloud=ReturnType<typeof cloud>;
