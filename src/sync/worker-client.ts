declare const SYNC_WORKER_VERSION:string;

export function analysisWorker(){
  const url=new URL('./dist/sync-worker.js',document.baseURI);
  url.searchParams.set('v',SYNC_WORKER_VERSION);
  return new Worker(url,{type:'module'});
}
