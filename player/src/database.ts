import {tr} from './i18n.ts';
let connection: Promise<IDBDatabase> | undefined;
export function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('guitar-detect.songs', 2);
      request.onupgradeneeded = event => {
        if (event.oldVersion < 1) {
          request.result.createObjectStore('songs', {keyPath: 'key'});
          request.result.createObjectStore('files');
        }
        request.result.createObjectStore('records');
        request.result.createObjectStore('matches');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onblocked = () => reject(Error(tr('Andere Player-Tabs schließen und neu laden.')));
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

