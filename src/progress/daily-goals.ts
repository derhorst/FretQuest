export type Day={hits:number;drills:number;perfect:number;ms:number;errors:number};
export function dayKey(date=new Date(),offset=0){
  return new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()+offset)).toISOString().slice(0,10);
}
export function day(key=dayKey()):Day{
  const empty={hits:0,drills:0,perfect:0,ms:0,errors:0};
  try{
    const saved=JSON.parse(localStorage.getItem('fq.day.'+key)??'null');
    if(saved)return {...empty,...saved};
    const old=JSON.parse(localStorage.getItem('fretquest.daily-lessons.v1')??'null');
    if(old?.day===new Date().toDateString()&&key===dayKey())return {...empty,...old};
  }catch{/* Optional legacy stats. */}
  return empty;
}
export function dailyXP(d:Day){return 10*(Number(d.hits>=20)+Number(d.drills>=2)+Number(d.perfect>=1));}
