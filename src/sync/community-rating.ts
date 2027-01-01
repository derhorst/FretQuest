import type {Anchor} from './anchors.ts';

export const standings=['new','trusted','rated','low'] as const;
export type Standing=typeof standings[number];
export type Feedback={up:number;down:number;standing:Standing};
export function validFeedback(row:Feedback){
  return standings.includes(row.standing)&&[row.up,row.down].every(n=>Number.isSafeInteger(n)&&n>=0);
}

export function trust({up,down}:Pick<Feedback,'up'|'down'>){
  return (up+2)/(up+down+4);
}

// Applied only to community submissions. Allow pickups, odd meters and slow pieces.
// Sparse anchors describe the average pace across all intervening performance bars.
export function timingIssue(anchors:Anchor[],duration:number){
  for(let i=0;i<anchors.length;i++){
    const a=anchors[i];
    if(a.scoreOrigin!==undefined&&a.scoreOrigin>duration)return 'outside';
    if(!i)continue;
    const prev=anchors[i-1];
    const pace=(a.seconds-prev.seconds)/(a.bar-prev.bar);
    if(pace<.1-1e-8||pace>60)return 'pace';
  }
}

// A client-supplied confidence value cannot improve the server ranking.
export function timingQuality(anchors:Anchor[],duration:number){
  const first=anchors[0],last=anchors.at(-1)!;
  const coverage=(last.seconds-first.seconds)/duration;
  const density=(anchors.length-1)/(last.bar-first.bar);
  return .6*coverage+.4*density;
}
