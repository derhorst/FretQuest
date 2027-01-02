import {fileId} from './file-id.ts';
import {CommunityError,transport} from '../sync/community-client.ts';
import {validId} from '../sync/community-wire.ts';
import {decodeScore,encodeScore,maxScoreBytes,validMeta,validScore,type ScoreMeta,type SharedScore} from '../sync/score-wire.ts';

// Transport adapters get a public content reference only. A WebTorrent adapter
// can resolve the swarm separately, without receiving credentials or filenames.
export type ScoreRef=Pick<SharedScore,'id'|'scoreId'|'bytes'>;
export interface ScoreSource {
  read(ref:Readonly<ScoreRef>,signal:AbortSignal):Promise<Uint8Array<ArrayBuffer>>;
}

export function d1Source(origin:string,send=fetch):ScoreSource{
  return {async read({id,scoreId},signal){
    const data=await transport(origin,'',signal,send)('score-get',{version:1,id,scoreId});
    return decodeScore(data);
  }};
}

// Only register sources the user has enabled. Neither the catalog nor a URL
// can enable a peer connection. All transports pass through the same checks.
export async function fetchScore(score:SharedScore,sources:readonly ScoreSource[],signal:AbortSignal){
  if(!validScore(score))throw Error('Invalid score metadata');
  const {id,scoreId,bytes}=score;
  const ref=Object.freeze({id,scoreId,bytes});
  let error:unknown=Error('No score source');
  for(const source of sources){
    signal.throwIfAborted();
    try{
      const data=await source.read(ref,signal);
      if(data.byteLength!==bytes)throw Error('Unexpected score size');
      const buffer=data.slice().buffer;
      if(await fileId(buffer)!==scoreId)throw Error('Score hash mismatch');
      signal.throwIfAborted();
      return new File([buffer],'score'+score.ext);
    }catch(e){
      signal.throwIfAborted();
      // A revoked publication must not fall through to a cached peer copy.
      if(e instanceof CommunityError&&[401,403,404,410].includes(e.status))throw e;
      error=e;
    }
  }
  throw error;
}

export function downloadScore(origin:string,score:SharedScore,signal:AbortSignal){
  return fetchScore(score,[d1Source(origin)],signal);
}

export async function shareScore(origin:string,token:string,signal:AbortSignal,file:File,scoreId:string,meta:ScoreMeta,confirmed:boolean){
  if(!confirmed||!validMeta(meta))throw Error('Missing publication permission');
  if(file.size>maxScoreBytes)throw new RangeError('Invalid score size');
  const bytes=await file.arrayBuffer();
  if(await fileId(bytes)!==scoreId)throw Error('Wrong score');
  const {title,artist,credit,license,url,track,ext,videoId}=meta;
  const id=await transport(origin,token,signal)('score-share',{
    version:1,scoreId,meta:{title,artist,credit,license,url,track,ext,videoId},confirmed,data:encodeScore(new Uint8Array(bytes))
  });
  if(!validId(id))throw Error('Invalid publication');
  return id;
}
