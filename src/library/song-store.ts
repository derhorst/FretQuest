import {reflectRecords} from '../progress/shared.ts';
import {tr} from '../i18n/i18n.ts';
import {database,complete} from './database.ts';
import {isVideoId} from '../sync/video-id.ts';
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
  track: number;
  trackName: string;
  backing?: Backing;
  updated: number;
  details?:import('./song-stats.ts').SongDetails;
}

export function songKey(scoreId: string, backing?: Backing) {
  return [scoreId, backing?.kind ?? 'solo', backing?.id ?? ''].join('.');
}

export function videoVersion(song:Song,id:string):Song {
  if(!isVideoId(id))throw Error(tr('Please include a valid YouTube video link.'));
  const backing:Backing={kind:'youtube',id};
  return {...song,backing,key:songKey(song.scoreId,backing),updated:Date.now()};
}

export function fileKeys(song: Song) {
  const keys = [song.scoreId];
  if (song.backing?.kind === 'local') keys.push(song.backing.id);
  return keys;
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
  // Opening a linked video also saves its track. Keep the original solo version.
  if (song.backing?.kind==='local') songs.delete(songKey(song.scoreId));
  if (preserveInfo) {
    const lookup = songs.get(song.key);
    lookup.onsuccess = () => {
      const previous: Song | undefined = lookup.result;
      if(previous){
        song.workId=previous.workId??song.workId;
        song.parentScoreId=previous.parentScoreId??song.parentScoreId;
      }
      if (previous?.artist !== undefined) {
        song.title = previous.title;
        song.artist = previous.artist;
      }
      songs.put(song);
    };
  } else songs.put(song);
  await complete(tx);
  reflectRecords(transferred);
}

// Link the stored score directly, even when it cannot be converted to an editable arrangement.
async function localAddVideo(source:Song,id:string) {
  const key=videoVersion(source,id).key;
  const tx=(await database()).transaction(['songs','files'],'readwrite');
  const songs=tx.objectStore('songs');
  const original=songs.get(source.key);
  const duplicate=songs.get(key);
  const file=tx.objectStore('files').getKey(source.scoreId);
  let added=false;
  file.onsuccess=()=>{
    if(file.result===undefined||!original.result||duplicate.result)return;
    songs.add(videoVersion(original.result,id));
    added=true;
  };
  await complete(tx);
  if(file.result===undefined||!original.result)throw Error(tr('File missing'));
  return {key,added};
}

async function localReadSong(song: Song) {
  const tx = (await database()).transaction('files');
  const requests = fileKeys(song).map(id => tx.objectStore('files').get(id));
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
  listSongs(): Promise<Song[]>;
  readSong(song: Song): Promise<File[]>;
  saveSong(song: Song, score: File, audio?: File, preserveInfo?: boolean,timing?:ReadonlyMap<string,string>): Promise<void>;
  removeSong(song: Song): Promise<void>;
}
export const localLibrary:LibraryProvider={
  addVideo:localAddVideo,
  listSongs:localListSongs, readSong:localReadSong, saveSong:localSaveSong, removeSong:localRemoveSong
};
let library=localLibrary;
export function setLibraryProvider(provider:LibraryProvider){library=provider;}
export const listSongs:LibraryProvider['listSongs']=()=>library.listSongs();
export const addVideo:LibraryProvider['addVideo']=(song,id)=>library.addVideo(song,id);
export const readSong:LibraryProvider['readSong']=song=>library.readSong(song);
export const saveSong:LibraryProvider['saveSong']=(...args)=>library.saveSong(...args);
export const removeSong:LibraryProvider['removeSong']=song=>library.removeSong(song);
