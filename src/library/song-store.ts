import {reflectRecords} from '../progress/shared.ts';
import {tr} from '../i18n/i18n.ts';
import {database,complete} from './database.ts';
import {songKey,sources,withSource,videoSource,findSource,savedOriginal} from './song-sources.ts';
export {songKey} from './song-sources.ts';
export type Backing =
  | { kind: 'local'; id: string; name: string }
  | { kind: 'youtube'; id: string };

export interface Song {
  key: string;
  scoreId: string;
  name: string;
  title: string;
  artist?: string;
  // A score hash identifies a revision. Work and parent survive edits and file transfers.
  workId?:string;
  parentScoreId?:string;
  publication?:Pick<import('../sync/score-wire.ts').SharedScore,'id'|'credit'|'license'|'url'>;
  track: number;
  trackName: string;
  /** Chosen fret, independent of automatic recording transposition. */
  capoOverride?:number;
  backing?: Backing;
  alternates?: Backing[];
  updated: number;
  details?:import('./song-stats.ts').SongDetails;
}

export function fileKeys(song: Song) {
  return [song.scoreId,...sources(song).flatMap(b=>b?.kind==='local'?[b.id]:[])];
}

export function unusedFiles(song: Song, remaining: Song[]) {
  const used = new Set(remaining.flatMap(fileKeys));
  return fileKeys(song).filter(id => !used.has(id));
}

async function localListSongs() {
  const tx = (await database()).transaction('songs');
  const request = tx.objectStore('songs').getAll();
  await complete(tx);
  return (request.result as Song[]).sort((a,b) => b.updated - a.updated);
}

// Metadata and files commit together. Reusing the content ID avoids duplicating large recordings.
async function localSaveSong(song: Song, score: File, audio?: File, preserveInfo = false, timing?:ReadonlyMap<string,string>) {
  if (song.backing?.kind === 'local' && !audio) throw new Error(tr('Missing recording'));
  const tx = (await database()).transaction(['songs','files','records'], 'readwrite');
  const transferred=new Map<string,string>();
  if(timing?.size){
    const store=tx.objectStore('records');
    const key=timing.keys().next().value!;
    const existing=store.get(key);
    existing.onsuccess=()=>{
      if(existing.result!==undefined&&existing.result!=='[]')return;
      timing.forEach((v,k)=>{store.put(v,k);transferred.set(k,v);});
    };
  }
  const files = tx.objectStore('files');
  const songs = tx.objectStore('songs');
  function addOnce(id: string, file: File) {
    const lookup = files.getKey(id);
    lookup.onsuccess = () => {
      if (lookup.result === undefined) files.put(file, id);
    };
  }
  addOnce(song.scoreId, score);
  if (song.backing?.kind === 'local' && audio) addOnce(song.backing.id, audio);
  // A fresh import may include the same score with a new YouTube URL.
  const lookup=songs.getAll(song.backing?.kind==='youtube'
    ?IDBKeyRange.bound(song.scoreId+'.',song.scoreId+'.\uffff'):song.key);
  lookup.onsuccess=()=>{
    const previous=savedOriginal(lookup.result,song);
    if(previous){
      song.key=previous.key;
      // A player or edit dialog may have been open while another tab added a link.
      song.alternates=withSource(previous,song.backing).alternates;
      if(preserveInfo){
        song.workId=previous.workId??song.workId;
        song.publication??=previous.publication;
        song.parentScoreId=previous.parentScoreId??song.parentScoreId;
        if(previous.artist!==undefined){
          song.title=previous.title;
          song.artist=previous.artist;
        }
      }
    }
    songs.put(song);
  };
  if(song.backing?.kind==='local'&&song.key!==songKey(song.scoreId)){
    const solo=songs.get(songKey(song.scoreId));
    solo.onsuccess=()=>{
      if(solo.result&&!solo.result.backing&&!solo.result.alternates?.length)songs.delete(solo.result.key);
    };
  }
  await complete(tx);
  reflectRecords(transferred);
}

// Change the source without copying the score, reading audio blobs or resetting progress.
async function localChangeSource(source:Song,change:(song:Song)=>Song) {
  const tx=(await database()).transaction(['songs','files'],'readwrite');
  const songs=tx.objectStore('songs');
  const original=songs.get(source.key);
  const file=tx.objectStore('files').getKey(source.scoreId);
  let added=false;
  file.onsuccess=()=>{
    const song:Song|undefined=original.result;
    if(file.result===undefined||!song)return;
    const updated=change(song);
    added=sources(updated).length>sources(song).length;
    songs.put({...updated,updated:Date.now()});
  };
  await complete(tx);
  if(file.result===undefined||!original.result)throw Error(tr('File missing'));
  return {key:source.key,added};
}

async function localAddVideo(source:Song,id:string){
  const video=videoSource(id);
  return localChangeSource(source,song=>withSource(song,video));
}

async function localSelectSource(source:Song,key:string){
  await localChangeSource(source,song=>findSource([song],key)??song);
}

async function localReadSong(song: Song) {
  const tx = (await database()).transaction('files');
  const filesStore=tx.objectStore('files');
  const requests=[filesStore.get(song.scoreId)];
  if(song.backing?.kind==='local')requests.push(filesStore.get(song.backing.id));
  await complete(tx);
  const files = requests.map(request => request.result as File);
  if (files.some(file => !file)) throw new Error(tr('File missing'));
  return files;
}

async function localRemoveSong(song: Song) {
  const tx = (await database()).transaction(['songs','files'], 'readwrite');
  const songs = tx.objectStore('songs');
  songs.delete(song.key);
  const remaining = songs.getAll();
  remaining.onsuccess = () => {
    for (const id of unusedFiles(song, remaining.result)) tx.objectStore('files').delete(id);
  };
  await complete(tx);
}


export interface LibraryProvider {
  addVideo(song:Song,id:string):Promise<{key:string;added:boolean}>;
  selectSource(song:Song,key:string):Promise<void>;
  listSongs(): Promise<Song[]>;
  readSong(song: Song): Promise<File[]>;
  saveSong(song: Song, score: File, audio?: File, preserveInfo?: boolean,timing?:ReadonlyMap<string,string>): Promise<void>;
  removeSong(song: Song): Promise<void>;
}
export const localLibrary:LibraryProvider={
  addVideo:localAddVideo,selectSource:localSelectSource,
  listSongs:localListSongs, readSong:localReadSong, saveSong:localSaveSong, removeSong:localRemoveSong
};
let library=localLibrary;
export function setLibraryProvider(provider:LibraryProvider){library=provider;}
export const listSongs:LibraryProvider['listSongs']=()=>library.listSongs();
export const selectSource:LibraryProvider['selectSource']=(song,key)=>library.selectSource(song,key);
export const addVideo:LibraryProvider['addVideo']=(song,id)=>library.addVideo(song,id);
export const readSong:LibraryProvider['readSong']=song=>library.readSong(song);
export const saveSong:LibraryProvider['saveSong']=(...args)=>library.saveSong(...args);
export const removeSong:LibraryProvider['removeSong']=song=>library.removeSong(song);
