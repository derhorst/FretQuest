// Some browser profiles do not expose Web Crypto on a local network origin.
// Keep the exact same IDs so saved arrangements and sync maps remain usable.
export async function fileId(bytes:ArrayBuffer,subtle:SubtleCrypto|null=globalThis.crypto?.subtle??null){
  let digest:Uint8Array;
  if(subtle) digest=new Uint8Array(await subtle.digest('SHA-256',bytes));
  else {
    const {sha256}=await import('@noble/hashes/sha2.js');
    digest=sha256(new Uint8Array(bytes));
  }
  return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
}
