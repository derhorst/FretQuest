import type {StorageUsage} from '../src/sync/admin-types.ts';

// Admission and the reservation trigger run as one SQL statement. A quota
// check in JS followed by a separate write would race across edge locations.
export async function reserveUpload(db:D1Database,key:string,bytes:number){
  const reserved=await db.prepare(`INSERT INTO r2_objects(key,bytes)
    SELECT ?,? FROM r2_usage WHERE reserved+?<=max_bytes AND puts<max_puts RETURNING key`)
    .bind(key,bytes,bytes).first();
  if(reserved)return 'ok';
  const limits=await db.prepare('SELECT puts>=max_puts AS exhausted FROM r2_usage').first();
  if(!limits)throw Error('Storage budget unavailable');
  return limits.exhausted?'uploads':'storage';
}

export async function reserveDownload(db:D1Database){
  return !!await db.prepare(`UPDATE r2_budget SET get_day=unixepoch()/86400,
    gets=CASE WHEN get_day=unixepoch()/86400 THEN gets+1 ELSE 1 END
    WHERE id=1 AND max_gets>0 AND (get_day<>unixepoch()/86400 OR gets<max_gets)
    RETURNING gets`).first();
}

export async function storageUsage(db:D1Database,active:boolean):Promise<StorageUsage>{
  const row=await db.prepare(`SELECT reserved AS bytes,max_bytes AS capacity,
    puts AS uploads,max_puts AS uploadLimit,gets AS downloads,max_gets AS downloadLimit
    FROM r2_usage`).first<Omit<StorageUsage,'active'>>();
  if(!row)throw Error('Storage budget unavailable');
  return {...row,active};
}
