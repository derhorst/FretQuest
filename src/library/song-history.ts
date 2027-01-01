import {read,save} from '../progress/storage.ts';

export function songStats(key:string){
  return read('song.'+key,{favorite:false,last:0,accuracy:0,progress:0,best:0});
}
export function updateSong(key:string,patch:Partial<ReturnType<typeof songStats>>){
  save('song.'+key,{...songStats(key),...patch});
}

export function mergeSongHistory(key:string,oldKeys:string[]){
  const all=[key,...oldKeys].map(songStats);
  const recent=all.reduce((a,b)=>a.last>=b.last?a:b);
  updateSong(key,{...recent,favorite:all.some(s=>s.favorite),best:Math.max(...all.map(s=>s.best))});
}
