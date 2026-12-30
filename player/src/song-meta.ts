export type Info = {title:string; artist:string};

export function songInfo(song: {title:string; artist?:string}): Info {
  if (song.artist !== undefined) return {title:song.title, artist:song.artist};
  const [title,...rest] = song.title.split(' – ');
  return {title,artist:rest.join(' – ')};
}

export function displaySong(song: {title:string; artist?:string}) {
  return [song.title,song.artist].filter(Boolean).join(' – ');
}

export function suggest(gp:Partial<Info>, tags:Partial<Info>, score:string, audio:string):Info {
  const names = [audio,score].filter(Boolean).map(name=>name.replace(/\.[^.]+$/,'').replaceAll('_',' ').trim());
  const pair = names.map(name=>name.match(/^(.+?)\s+[-–—]\s+(.+)$/)).find(Boolean);
  return {
    title:gp.title?.trim() || tags.title?.trim() || pair?.[2] || names[0] || '',
    artist:gp.artist?.trim() || tags.artist?.trim() || pair?.[1] || ''
  };
}
