import {tr} from '../i18n/i18n.ts';
import {linkedCopies} from './song-sources.ts';
import {mergeSongHistory} from './song-history.ts';
let connection: Promise<IDBDatabase> | undefined;
export function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('guitar-detect.songs', 3);
      request.onupgradeneeded = event => {
        if (event.oldVersion < 1) {
          request.result.createObjectStore('songs', {keyPath: 'key'});
          request.result.createObjectStore('files');
        }
        if(event.oldVersion<2){
          request.result.createObjectStore('records');
          request.result.createObjectStore('matches');
        }
        if(event.oldVersion>0&&event.oldVersion<3){
          const transaction=request.transaction!;
          const songs=transaction.objectStore('songs');
          const rows=songs.getAll();
          rows.onsuccess=()=>{
            for(const {song,copies} of linkedCopies(rows.result)){
              songs.put(song);
              for(const copy of copies)songs.delete(copy.key);
              transaction.addEventListener('complete',()=>mergeSongHistory(song.key,copies.map(s=>s.key)));
            }
          };
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onblocked = () => reject(Error(tr('Close other player tabs and reload.')));
      request.onerror = () => reject(request.error);
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

export function complete(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

