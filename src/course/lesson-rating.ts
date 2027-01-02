export const starThresholds=[0,60,80,90,100] as const;
export const maxStars=starThresholds.length;
export const xpPerStar=50;

// Keep the v1 storage format. The old two-star records could be either
// completion + clean (3) or completion + microphone (5).
const records=Array.from({length:maxStars+1},(_,n)=>String((1<<n)-1));
export function readStars(value:string|null|undefined){
  return value==='5'?2:Math.max(0,records.indexOf(value??''));
}
export const starRecord=(stars:number)=>records[stars];
export const starDisplay=(stars:number)=>'★'.repeat(stars)+'☆'.repeat(maxStars-stars);

// Only completed exercises are rated. A replay earns XP for improvements only.
export function lessonRating(hits:number,errors:number,hints:number,previous=0){
  const percent=Math.floor(100*hits/Math.max(1,hits+errors));
  const earned=starThresholds.filter(min=>percent>=min&&(min<100||hints===0)).length;
  const best=Math.max(previous,earned);
  return {percent,earned,best,xp:(best-previous)*xpPerStar};
}
