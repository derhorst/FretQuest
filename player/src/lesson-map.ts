import {tr} from './i18n.ts';
import {course,type Lesson} from './course.ts';

function grade(level:string,title:string,tone:string,goal:string,ids:string){
  const lessons=ids.split(' ').map(id=>{
    const lesson=course.find(l=>l.id===id);
    if(!lesson)throw Error(tr('Missing lesson ')+id);
    return lesson;
  });
  return {level,title,tone,goal,lessons};
}
export const grades=[
  grade(tr('Beginner'),tr('First sounds'),'#f3f5ff',tr('Learn the strings, play your first chords and change in time.'),
    'start1 start2 neck1 ear1 ear9 chord1 sound1 chord2 chord3 open1 sound2 open2 sound4 beat1'),
  grade(tr('Beginner'),tr('Strumming and picking'),'#ffdb62',tr('Combine open chords with melodies, alternate picking and fingerpicking.'),
    'neck2 neck3 solo1 ear2 ear10 solo2 chord4 sound3 open3 open4 beat2 pick1 scale1 ear3 ear4'),
  grade(tr('Beginner'),tr('Playing independently'),'#ffab65',tr('Connect bass and melody and explore different ways of playing.'),
    'neck4 gym1 gym2 solo3 solo4 beat3 pick2 rock2 scale2 blues1 ear11 ear5 final1'),
  grade(tr('Intermediate'),tr('Barre chords and keys'),'#63e9ac',tr('Move chord shapes and learn how major and minor chords work.'),
    'rock1 scale3 scale4 scale5 major1 major2 caged1 caged4 ear6 ear14'),
  grade(tr('Intermediate'),tr('Chords over the neck'),'#72bcff',tr('Practice movable shapes and find target notes for each chord.'),
    'rock3 caged2 caged3 caged5 caged6 major3 major4 pick3 ear7 ear12'),
  grade(tr('Intermediate'),tr('Improvisation and Blues'),'#c29cff',tr('Extend your range and combine major scale positions with blues accompaniment.'),
    'major5 major6 major7 major8 blues2 blues3 ear8'),
  grade(tr('Advanced'),tr('Melody and harmony'),'#ff8393',tr('Play at intervals and groups of three. Transfer chord functions to a second key.'),
    'major9 scale6 bridge1 jazz1 jazz2 jazz3 ear13')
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
