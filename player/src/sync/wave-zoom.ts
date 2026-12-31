// The slider uses powers of two so its first step works for short clips and long songs.
export function waveWidth(viewport:number,duration:number,level:number){
  const limit=Math.max(viewport,Math.min(8_000_000,duration*1000));
  return Math.round(Math.min(limit,viewport*2**Math.max(0,level)));
}

export function zoomScroll(width:number,viewport:number,fraction:number,x:number){
  return Math.max(0,Math.min(width-viewport,width*fraction-x));
}
