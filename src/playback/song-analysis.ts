import type {Span} from './song-parts.ts';

export type Outcome='early'|'late'|'wrong'|'missed'|'onTime';
export type Attempt={bar:number;result:Outcome;offset?:number;chord?:string};
export type Trouble=Span & {errors:number};
export type Change={from:string;to:string;total:number;errors:number;early:number;late:number;earlyMs:number;lateMs:number;firstError?:number};
export type Report=ReturnType<typeof analyse>;

export function analyse(attempts:Attempt[],extras=0){
  const counts={early:0,late:0,wrong:0,missed:0,onTime:0};
  const changes=new Map<string,Change>(),errors=new Map<number,number>();
  let previous:Attempt|undefined,earlyMs=0,lateMs=0;
  for(const a of attempts){
    counts[a.result]++;
    const ms=Math.abs(a.offset??0)*1000;
    if(a.result==='early')earlyMs+=ms;
    if(a.result==='late')lateMs+=ms;
    if(a.result!=='onTime')errors.set(a.bar,(errors.get(a.bar)??0)+1);
    // Only the first strike of a changed chord is a transition.
    if(a.chord&&previous?.chord&&previous.chord!==a.chord&&previous.result!=='missed'&&previous.result!=='wrong'){
      const id=previous.chord+'>'+a.chord;
      const group:Change=changes.get(id)??{from:previous.chord,to:a.chord,total:0,errors:0,early:0,late:0,earlyMs:0,lateMs:0};
      group.total++;
      if(a.result!=='onTime'){
        group.errors++;
        group.firstError??=a.bar;
      }
      if(a.result==='late'){group.late++;group.lateMs+=ms;}
      if(a.result==='early'){group.early++;group.earlyMs+=ms;}
      changes.set(id,group);
    }
    previous=a;
  }
  const passages:Trouble[]=[];
  for(const [bar,count] of [...errors].sort(([a],[b])=>a-b)){
    const last=passages.at(-1);
    if(last&&bar<=last.end+1&&bar-last.start<4){
      last.end=bar+1;
      last.errors+=count;
    }else passages.push({start:bar,end:bar+1,errors:count});
  }
  const worst=[...changes.values()].filter(c=>c.errors).sort((a,b)=>b.errors-a.errors||a.total-b.total).slice(0,3);
  for(const c of worst){
    c.earlyMs=Math.round(c.earlyMs/(c.early||1));
    c.lateMs=Math.round(c.lateMs/(c.late||1));
  }
  return {counts,extras,total:attempts.length,changes:worst,
    earlyMs:Math.round(earlyMs/(counts.early||1)),lateMs:Math.round(lateMs/(counts.late||1)),
    passages:passages.sort((a,b)=>b.errors-a.errors).slice(0,3)};
}
