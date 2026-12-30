import {tr} from './i18n.ts';
import {course,type Lesson} from './course.ts';

function grade(level:string,title:string,tone:string,goal:string,ids:string){
  const lessons=ids.split(' ').map(id=>{
    const lesson=course.find(l=>l.id===id);
    if(!lesson)throw Error(tr('Fehlende Lektion ')+id);
    return lesson;
  });
  return {level,title,tone,goal,lessons};
}
export const grades=[
  grade(tr('Einstieg'),tr('Erste Klänge'),'#f3f5ff',tr('Orientiere dich auf den Saiten, greife deine ersten Akkorde und wechsle im Puls.'),
    'start1 start2 neck1 ear1 chord1 sound1 chord2 chord3 open1 sound2 open2 sound4 beat1'),
  grade(tr('Einstieg'),tr('Begleiten und zupfen'),'#ffdb62',tr('Kombiniere offene Griffe mit Melodien, Wechselschlag und Fingerpicking.'),
    'neck2 neck3 solo1 ear2 solo2 chord4 sound3 open3 open4 beat2 pick1 scale1 ear3 ear4'),
  grade(tr('Einstieg'),tr('Selbstständig spielen'),'#ffab65',tr('Verbinde Bass und Melodie und erkunde verschiedene Spielweisen.'),
    'neck4 gym1 gym2 solo3 solo4 beat3 pick2 rock2 scale2 blues1 ear5 final1'),
  grade(tr('Aufbau'),tr('Barré und Tonarten'),'#63e9ac',tr('Verschiebe Griffbilder und lerne, wie Dur und Moll aufgebaut sind.'),
    'rock1 scale3 scale4 scale5 major1 major2 caged1 caged4 ear6'),
  grade(tr('Aufbau'),tr('Akkorde über den Hals'),'#72bcff',tr('Übe bewegliche Formen und finde zu einem Akkord passende Zieltöne.'),
    'rock3 caged2 caged3 caged5 caged6 major3 major4 pick3 ear7'),
  grade(tr('Aufbau'),tr('Improvisation und Blues'),'#c29cff',tr('Erweitere den Tonumfang und verbinde die Dur-Lagen mit Blues-Begleitung.'),
    'major5 major6 major7 major8 blues2 blues3 ear8'),
  grade(tr('Fortgeschritten'),tr('Melodie und Harmonie'),'#ff8393',tr('Spiele in Intervallen und Dreiergruppen. Übertrage Akkordfunktionen in eine zweite Tonart.'),
    'major9 scale6 bridge1 jazz1 jazz2 jazz3')
];
export const ordered=grades.flatMap(g=>g.lessons);
export function findLessons(lessons:Lesson[],query:string){
  const words=query.trim().toLowerCase().split(/\s+/);
  return lessons.filter(l=>words.every(word=>(l.title+' '+l.path+' '+l.tip).toLowerCase().includes(word)));
}

// Keep the selected order even after the completed lesson leaves the open-only list.
export function nextLesson(current:Lesson,topics:boolean,query:string,unfinished:boolean,progress:Record<string,number>){
  const order=topics?course.filter(l=>l.path===current.path):ordered;
  const i=order.findIndex(l=>l.id===current.id);
  if(i<0)return;
  return findLessons(order.slice(i+1),query).find(l=>!unfinished||!progress[l.id]);
}
