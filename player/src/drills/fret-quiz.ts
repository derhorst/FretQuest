import {tr} from '../i18n/i18n.ts';
export type Spot = { string:number; fret:number; midi:number };
export const ROUND_SIZE = 10;

export function makeDeck(open:readonly number[], low:number, high:number, pool:string,last?:Spot):Spot[]{
  const spots:Spot[]=[];
  open.forEach((base,string)=>{
    for(let fret=low;fret<=high;fret++){
      const midi=base+fret;
      const pc=midi%12;
      if(pool==='all' || (pool==='natural' ? [0,2,4,5,7,9,11].includes(pc) : pc===Number(pool))){
        spots.push({string,fret,midi});
      }
    }
  });
  if(!spots.length) throw new RangeError(tr('No playable positions'));
  const deck:Spot[]=[];
  let bag:Spot[]=[];
  while(deck.length<ROUND_SIZE){
    if(!bag.length) bag=spots.slice();
    const previous=deck.at(-1)??last;
    const different=bag.filter(s=>s.string!==previous?.string);
    const options=different.length?different:bag;
    const pick=options[Math.floor(Math.random()*options.length)];
    deck.push(pick);
    bag.splice(bag.indexOf(pick),1);
  }
  return deck;
}

export function reward(errors:number,hinted:boolean){
  return hinted ? 0 : Math.max(0,100-25*errors);
}

export function secondsLeft(start:number|undefined,now:number){
  return start===undefined?60:Math.max(0,Math.ceil((start+60000-now)/1000));
}
