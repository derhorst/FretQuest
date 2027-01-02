export interface Anchor {
  bar: number;
  seconds: number;
  /** Absent on manual anchors, including those from previous versions. */
  confidence?: number;
  /** Recording time at the printed bar line before the first score drag. */
  scoreOrigin?: number;
  /** The repeated phrase had to be fitted to an incompatible time span. */
  uncertain?:boolean;
  /** Whole bars heard after this written bar, before the next downbeat. */
  extraBars?:number;
  /** The extra audio was matched to further passes of this very bar. */
  repeatBar?:true;
}

export const validExtraBars=(n:number)=>Number.isInteger(n)&&n>=1&&n<=4;
export const time=(x:number)=>Number.isFinite(x)&&x>=0&&x<=86400;
export const bar=(x:number)=>Number.isInteger(x)&&x>=0&&x<=50000;
export function cleanAnchors(anchors:Anchor[]):Anchor[]{
  if(!Array.isArray(anchors)||anchors.length>50001)throw Error('Invalid anchors');
  return anchors.map((a,i)=>{
    const prev=anchors[i-1];
    if(!a||!bar(a.bar)||!time(a.seconds)||(prev&&(a.bar<=prev.bar||a.seconds<=prev.seconds))||
      (a.confidence!==undefined&&(!Number.isFinite(a.confidence)||a.confidence<0||a.confidence>1))||
      (a.extraBars!==undefined&&!validExtraBars(a.extraBars))||
      (a.repeatBar!==undefined&&(a.repeatBar!==true||!a.extraBars))||
      (a.scoreOrigin!==undefined&&!time(a.scoreOrigin)))throw Error('Invalid anchor');
    return {bar:a.bar,seconds:a.seconds,confidence:a.confidence,scoreOrigin:a.scoreOrigin,uncertain:a.uncertain===true||undefined,
      extraBars:a.extraBars,...(a.repeatBar?{repeatBar:true as const}:{})};
  });
}
