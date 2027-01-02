import {tr} from '../i18n/i18n.ts';
import {database,complete} from '../library/database.ts';

export interface RecordProvider {
  load():Promise<Map<string,string>>;
  put(key:string,value:string):Promise<void>;
}
const local:RecordProvider={
  async load(){
    const tx=(await database()).transaction('records');
    const store=tx.objectStore('records');
    const keys=store.getAllKeys(), values=store.getAll();
    await complete(tx);
    return new Map(keys.result.map((key,i)=>[String(key),values.result[i]]));
  },
  async put(key,value){
    const tx=(await database()).transaction('records','readwrite');
    tx.objectStore('records').put(value,key);
    await complete(tx);
  }
};
const allowed=/^guitar-detect\.(scale-best|rank|frets|chords|learn|sync)\.v1\./;
let provider:RecordProvider|undefined;
let cache=new Map<string,string>();
let keys:string[]=[];
function warn(){
  if(document.getElementById('dbNotice')) return;
  const note=document.createElement('div');
  note.id='dbNotice';
  note.textContent=tr('Local database not available. Please close and reload other player tabs.');
  document.body.prepend(note);
}
export async function initRecords(source:RecordProvider=local){
  try {
    cache=await source.load();
    keys=[];
    provider=source;
    // Keep legacy values as a fallback until the migration is durable.
    for(const key of Object.keys(localStorage)){
      if(!allowed.test(key) || cache.has(key)) continue;
      const value=localStorage.getItem(key)!;
      cache.set(key,value);
      await source.put(key,value);
    }
    window.addEventListener('storage',e=>{
      if(e.key && allowed.test(e.key) && e.newValue!==null) cache.set(e.key,e.newValue);
    });
  }catch{warn();}
}
export function reflectRecords(values:ReadonlyMap<string,string>){
  for(const [key,value] of values){
    cache.set(key,value);
    try {localStorage.setItem(key,value);} catch { /* IndexedDB is authoritative. */ }
  }
}
export function storeRecord(key:string,value:string){
  if(!provider) return localStorage.setItem(key,value);
  cache.set(key,value);
  // Synchronous mirror keeps existing tabs and page navigation working.
  try {localStorage.setItem(key,value);} catch { /* IndexedDB is authoritative. */ }
  void provider.put(key,value).catch(warn);
}
export const records={
  get length(){return provider?cache.size:localStorage.length;},
  key(i:number){
    if(!provider)return localStorage.key(i);
    // Updates preserve Map order and new entries only append. Avoid copying
    // the whole library for every key while looking up a song's recordings.
    if(keys.length!==cache.size)keys=Array.from(cache.keys());
    return keys[i]??null;
  },
  getItem:(key:string)=>provider?cache.get(key)??null:localStorage.getItem(key),
  setItem:storeRecord
};
