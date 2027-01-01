export function isVideoId(value:unknown):value is string {
  return typeof value==='string'&&/^[\w-]{11}$/.test(value);
}

export const maxRelatedVideos=10;
export function relatedVideos(ids:unknown):string[] {
  if(!Array.isArray(ids)||ids.length>maxRelatedVideos)return [];
  return [...new Set(ids.filter(isVideoId))];
}

/** Only pass a video ID to the official player, never arbitrary embed URLs. */
export function videoId(value:string):string | null {
  try {
    const url=new URL(value.trim());
    if (!['https:','http:'].includes(url.protocol)) return null;
    const host=url.hostname.replace(/^(www|m|music)\./,'');
    const [,path,part]=url.pathname.split('/');
    const id=host==='youtu.be' ? path : host==='youtube.com' || host==='youtube-nocookie.com'
      ? path==='watch' ? url.searchParams.get('v') : ['shorts','embed','live'].includes(path) ? part : null
      : null;
    return isVideoId(id) ? id : null;
  } catch { return null; }
}
