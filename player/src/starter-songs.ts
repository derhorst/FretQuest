// Catalog metadata is shared by the library, the lesson map and the player.
// Keep IDs stable. They identify local scores and progress on each arrangement.
export const parts=['chords','melody','advanced'] as const;
export type Part=typeof parts[number];
type Label=[string,string];
export type StarterSong={
  id:string;title:string;artist:string;style:Label;tempo:number;meter:[number,number];
  difficulty:1|2|3;hue:number;tip:Label;advanced:Label;
  edition?:{name:string;url:string};
};
const library='https://tile.loc.gov/storage-services/public/music/';
export const starters:StarterSong[]=[
  {
    id:'grace',title:'Amazing Grace',artist:'Traditional',style:['Folk','Folk'],
    tempo:78,meter:[3,4],difficulty:1,hue:162,
    tip:['Count in threes. Change grips on beat one and let the chord ring.',
      'Zähle bis drei. Wechsle auf der Eins und lass den Griff klingen.'],
    advanced:['Bass and double stops','Bass und Doppelgriffe'],
    edition:{name:'New Britain · The Southern Harmony, 1835, 8t',url:'https://hymnary.org/hymn/SouH1835/8t'}
  },
  {
    id:'susanna',title:'Oh! Susanna',artist:'Stephen Foster',style:['Folk','Folk'],
    tempo:82,meter:[2,4],difficulty:1,hue:35,
    tip:['Prepare the next grip on beat two. Keep the pick moving between the bass and the strum.',
      'Bereite auf der Zwei den nächsten Griff vor. Bewege das Plektrum vom Bass zum Akkord.'],
    advanced:['Alternating bass','Wechselbass'],
    edition:{name:'W. Clifton · J. F. Atwill, 1848, pp. 4–5',url:library+'mussm2-sm1848-440920/mussm2-sm1848-440920.pdf#page=2'}
  },
  {
    id:'bells',title:'Jingle Bells',artist:'James Pierpont',style:['Holiday','Weihnachten'],
    tempo:96,meter:[4,4],difficulty:1,hue:201,
    tip:['Leave space after each phrase. Pick the repeated notes with a small wrist motion.',
      'Lass nach jeder Phrase Platz. Spiele wiederholte Töne mit kleinen Bewegungen aus dem Handgelenk.'],
    advanced:['Offbeat strumming','Offbeat-Anschläge'],
    edition:{name:'The One Horse Open Sleigh, 1857 · Students’ Songs, 1880',url:library+'mussm2-sm1857-620520/mussm2-sm1857-620520.pdf'}
  },
  {
    id:'circle',title:'Will the Circle Be Unbroken?',artist:'Charles H. Gabriel',style:['Country','Country'],
    tempo:84,meter:[4,4],difficulty:2,hue:322,
    tip:['Keep beats two and four light. Hear how the short pickup leads to each new line.',
      'Spiele die Zwei und Vier locker. Höre, wie der kurze Auftakt jede neue Zeile einleitet.'],
    advanced:['Bass, strum and upstroke','Bass, Abschlag und Aufschlag'],
    edition:{name:'Kingdom Songs, 1921, no. 148',url:'https://hymnary.org/hymn/KS1921/148'}
  },
  {
    id:'greensleeves',title:'Greensleeves',artist:'Traditional',style:['English air','Englische Weise'],
    tempo:90,meter:[6,8],difficulty:2,hue:135,
    tip:['Feel two groups of three. Let the thumb lead each group and keep the high notes ringing.',
      'Spüre zwei Dreiergruppen. Beginne jede Gruppe mit dem Daumen und lass die hohen Töne klingen.'],
    advanced:['Fingerpicking','Fingerpicking'],
    edition:{name:'Greensleeves · W. Chappell, 1859, pp. 227–233',url:'https://www.hymnsandcarolsofchristmas.com/Text/Chappell2/greensleeves.htm'}
  },
  {
    id:'maple',title:'Maple Leaf Rag',artist:'Scott Joplin',style:['Ragtime · A strain','Ragtime · A-Teil'],
    tempo:64,meter:[2,4],difficulty:3,hue:18,
    tip:['Start at half speed. Keep the thumb steady while the upper voice plays between beats.',
      'Beginne mit halbem Tempo. Halte den Daumen im Puls und spiele die Oberstimme zwischen den Schlägen.'],
    advanced:['Syncopated picking','Synkopiertes Zupfen'],
    edition:{name:'John Stark & Son, 1899, p. 3 · A strain',url:library+'musihas-200033265/musihas-200033265.pdf#page=3'}
  },
  {
    id:'switchyard',title:'Switchyard Lights',artist:'FretQuest',style:['Rock','Rock'],
    tempo:94,meter:[4,4],difficulty:2,hue:256,
    tip:['Move the power chord shape as a unit. Stop the strings in the gaps.',
      'Verschiebe den Powerchord als Einheit. Dämpfe die Saiten in den Pausen ab.'],
    advanced:['Power chord accents','Powerchord-Akzente']
  },
  {
    id:'riverbend',title:'Riverbend Twelve',artist:'FretQuest',style:['Blues','Blues'],
    tempo:96,meter:[12,8],difficulty:2,hue:219,
    tip:['Count four groups of three. Play the long note then the short answer on the third subdivision.',
      'Zähle vier Dreiergruppen. Spiele den langen Ton und die kurze Antwort auf der dritten Unterteilung.'],
    advanced:['Shuffle with sixths','Shuffle mit Sexten']
  },
  {
    id:'iron',title:'Iron Lantern',artist:'FretQuest',style:['Metal','Metal'],
    tempo:105,meter:[4,4],difficulty:3,hue:351,
    tip:['Rest the edge of your picking hand near the bridge. Release it for each power chord accent.',
      'Lege die Handkante nahe am Steg auf. Hebe sie für die Powerchord-Akzente leicht an.'],
    advanced:['Pedal tone and power chords','Pedalton und Powerchords']
  }
];
export const partNames:Record<Part,Label>={
  chords:['Easy chords','Einfache Akkorde'],melody:['Melody','Melodie'],advanced:['Advanced','Erweitert']
};
export type StarterSelection={song:StarterSong;part:Part};
export function starterLink(song:StarterSong,part:Part='chords'){
  return 'practice.html?starter='+song.id+'&part='+part;
}
export function starterKey(song:StarterSong,part:Part){
  return 'starter-v1.'+song.id+'.'+part;
}
export function starterFromQuery(params:URLSearchParams):StarterSelection|undefined{
  const song=starters.find(s=>s.id===params.get('starter'));
  if(!song)return;
  return {song,part:parts.find(p=>p===params.get('part'))??'chords'};
}
const encores:[string,Part][]=[
  ['grace','melody'],['susanna','chords'],['bells','advanced'],['switchyard','chords'],
  ['greensleeves','advanced'],['riverbend','advanced'],['maple','melody']
];
export function encore(level:number):StarterSelection{
  const [id,part]=encores[level-1];
  return {song:starters.find(song=>song.id===id)!,part};
}
