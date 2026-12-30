export type Change={from:string;to:string;errors:number;hits:number};
export function hardest(changes:Change[]){
  return [...changes].sort((a,b)=>b.errors-a.errors ||
    a.hits-b.hits || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

export class Round {
  start?:number;
  score=0;
  hits=0;
  streak=0;
  bpm=45;
  errors=0;
  failed=0;
  constructor(timed:boolean){this.timed=timed;}
  readonly timed:boolean;
  seconds(now:number){
    const elapsed=this.start===undefined?0:Math.floor((now-this.start)/1000);
    return this.timed?Math.max(0,60-elapsed):elapsed;
  }
  expired(now:number){return this.timed && this.seconds(now)===0;}
  miss(){this.streak=0;this.failed++;this.errors++;}
  hit(now:number,attempts:number){
    if(this.expired(now)) return;
    const extra=Math.max(0,attempts-1-this.failed);
    this.errors+=extra;
    const faults=this.failed+extra;
    this.failed=0;
    this.hits++;
    if(this.start===undefined){
      this.start=now;
      return {gain:0,extra};
    }
    this.streak=faults?0:this.streak+1;
    if(this.streak && this.streak%4===0) this.bpm=Math.min(150,this.bpm+5);
    const gain=Math.max(0,100-25*faults);
    this.score+=gain;
    return {gain,extra};
  }
}
