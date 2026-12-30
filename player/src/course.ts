import {tr} from './i18n.ts';
import {drills} from './ear-drills.ts';
import {majorLessons} from './major-course.ts';
// Numeric steps start with the string (1 = high E), followed by the fret.
export type Lesson={id:string;path:string;title:string;tip:string;steps:string[];requires:string[];recall:boolean};
export const course:Lesson[]=[];
function path(name:string,id:string,requires:string[],rows:[string,string,string,boolean?][]){
  rows.forEach(([title,tip,sequence,recall=false],i)=>{
    const key=id+(i+1);
    course.push({id:key,path:name,title,tip,steps:sequence.split(' '),requires,recall});
    requires=[key];
  });
}
path(tr('Einstieg'),'start',[],[
  [tr('Deine sechs Saiten'),tr('Stimme ohne Capo auf E A D G B e. B heißt auf Deutsch H. Zupfe von der dicksten Saite zur dünnsten. ○ bedeutet leer, also ohne Greifhand.'),'60 50 40 30 20 10'],
  [tr('Der erste Bund'),tr('Setze den Zeigefinger knapp vor das erste Bundstäbchen der dünnsten Saite. Wechsle zwischen leer und gegriffen. Wenn es schnarrt, rücke näher ans Stäbchen.'),'10 11 10 11 10']
]);
path(tr('Griffbrett'),'neck',['start2'],[
  [tr('Die Basssaiten'),tr('Suche die drei dicken Saiten. Die tiefe E-Saite ist Nummer 6, A ist 5 und D ist 4. Lass immer nur eine klingen.'),'60 40 50 40 60 50',true],
  [tr('Drei Töne auf A'),tr('Jeder Bund erhöht den Ton um einen Halbton. Spiele A leer, H im zweiten und C im dritten Bund. Nutze Mittel- und Ringfinger.'),'50 52 53 52 50 53'],
  [tr('Orientierung'),tr('Auf der tiefen E-Saite findest du F in Bund 1 und G in Bund 3. Merke dir G an der ersten großen Bundmarkierung.'),'60 61 63 61 63 60'],
  [tr('Saitenprofi'),tr('Finde die Töne auf den angegebenen Saiten aus dem Gedächtnis. Falls du festhängst, nutze den Tipp.'),'63 53 50 61 52 60 40 53',true]
]);
path(tr('Melodie'),'solo',['start2'],[
  [tr('Finger unabhängig bewegen'),tr('Auf der hohen E-Saite hat jeder Finger einen Bund. Beginne mit dem Zeigefinger im ersten Bund und ende mit dem kleinen Finger im vierten.'),'11 12 13 14 13 12 11'],
  [tr('Saitenwechsel'),tr('Wechsle langsam zwischen den beiden dünnsten Saiten. Stoppe den vorherigen Ton mit der Anschlaghand.'),'20 21 23 10 11 13 11 10 23 21 20'],
  [tr('C-Dur aufwärts'),tr('Spiele C bis zum hohen C. Nimm für Bund 1 den Zeige-, für 2 den Mittel- und für 3 den Ringfinger.'),'53 40 42 43 30 32 20 21'],
  [tr('Berg und Tal'),tr('Spiele die Tonleiter hinauf und zurück. Zähle gleichmäßig mit und wechsle beim Zupfen zwischen Zeige- und Mittelfinger.'),'53 40 42 43 30 32 20 21 20 32 30 43 42 40 53']
]);
path(tr('Akkorde'),'chord',['start2'],[
  [tr('E-Moll'),tr('Greife A- und D-Saite im zweiten Bund mit Mittel- und Ringfinger. Schlage alle sechs Saiten dreimal locker an. Dämpfe sie zwischen den Anschlägen kurz ab.'),'Em Em Em'],
  [tr('A-Moll'),tr('Schiebe beide Finger eine Saite Richtung Boden. Setze den Zeigefinger auf die zweite Saite im ersten Bund. Beginne den Anschlag auf der A-Saite.'),'Am Am Am'],
  [tr('Der erste Wechsel'),tr('Wechsle zwischen den beiden Mollgriffen. Halte die Finger dicht über den Saiten und bewege Mittel- und Ringfinger als Paar.'),'Em Am Em Am Em Am'],
  [tr('C-Dur im Wechsel'),tr('Lass beim Wechsel von Am zu C Zeige- und Mittelfinger liegen. Nur der Ringfinger wandert zur A-Saite in den dritten Bund.'),'Am C Am C Am C']
]);
// Shapes are named for their open form. Every voicing here sounds C major.
export const caged=new Map<string,[string,string]>([
  ['C:C',['x 3 2 0 1 0','-32-1-']],
  ['C:A',['x 3 5 5 5 3','-12341']],
  ['C:G',['8 7 5 5 5 x','43111-']],
  ['C:E',['8 10 10 9 8 8','134211']],
  ['C:D',['x x 10 12 13 12','--1243']]
]);
path('CAGED','caged',['start2'],[
  [tr('C-Form · offene Lage'),tr('CAGED verbindet fünf Dur-Griffe auf dem Hals. Der Buchstabe benennt die Griffform. Hier klingt immer C-Dur mit den Tönen C, E und G. Spiele die beiden Grundtöne C einzeln, dann den Griff.'),'53 21 C:C 53 C:C'],
  [tr('A-Form · Bund 3'),tr('Das C auf der A-Saite bleibt liegen. Der Zeigefinger ersetzt den Sattel des offenen A-Griffs als Barré im 3. Bund. Die drei anderen Finger greifen Bund 5. Wechsle zwischen den beiden C-Dur-Griffen.'),'53 35 C:A C:C C:A'],
  [tr('G-Form · Bund 5'),tr('Die drei Töne im 5. Bund kennst du aus der A-Form. Greife sie nun mit dem Zeigefinger zusammen. Setze den kleinen Finger auf das tiefe C in Bund 8. Lass bei dieser verkürzten G-Form die hohe E-Saite aus.'),'35 68 C:G C:A C:G'],
  [tr('E-Form · Bund 8'),tr('Das tiefe C im 8. Bund wird zum Barré. Setze darüber einen E-Dur-Griff. Prüfe die Grundtöne auf beiden E-Saiten und auf der D-Saite.'),'68 410 18 C:E C:G C:E'],
  [tr('D-Form · Bund 10'),tr('Der Grundton auf der D-Saite in Bund 10 verbindet E- und D-Form. Greife darüber das Dreieck aus dem offenen D-Griff. Schlage nur die vier dünnen Saiten an.'),'410 213 C:D C:E C:D'],
  [tr('Fünf Formen verbinden'),tr('Spiele C-Dur den Hals hinauf und zurück. Hör auf die wechselnde Klangfarbe. Im 12. Bund beginnt der Kreislauf eine Oktave höher.'),'C:C C:A C:G C:E C:D C:E C:G C:A C:C']
]);
const bothWays=(up:string)=>[up,...up.split(' ').slice(0,-1).reverse()].join(' ');
path(tr('Tonleitern'),'scale',['start2'],[
  [tr('A-Moll-Pentatonik'),tr('Fünf verschiedene Töne bilden die Moll-Pentatonik. Spiele A, C, D, E, G bis zum nächsten A und zurück. Bleib mit dem Zeigefinger im 5. Bund.'),'65 68 55 57 45 47 45 57 55 68 65'],
  [tr('Die ganze Box'),tr('Erweitere die Pentatonik über alle sechs Saiten. Auf jeder Saite liegen zwei Töne. Nutze Finger 1 und 3 für zwei Bünde Abstand, 1 und 4 für drei.'),bothWays('65 68 55 57 45 47 35 37 25 28 15 18')],
  [tr('Natürliches A-Moll'),tr('Ergänze H und F zur Pentatonik. Höre auf die Halbtonschritte H–C und E–F. Spiele erst langsam aufwärts und dann zurück.'),bothWays('65 67 68 55 57 58 45 47')],
  [tr('G-Dur · bewegliche Form'),tr('Beginne mit dem Mittelfinger auf G in Bund 3. Die Halbtonschritte liegen zwischen Stufe 3 und 4 sowie 7 und 8. Lass den Zeigefinger über Bund 2.'),bothWays('63 65 52 53 55 42 44 45')],
  [tr('C-Dur · Lage wechseln'),tr('Verschiebe das G-Dur-Muster fünf Bünde nach oben. Beginne mit Finger 2 auf C in Bund 8. Die Abstände bleiben gleich.'),bothWays('68 610 57 58 510 47 49 410')],
  [tr('C-Dur in Dreiergruppen'),tr('Spiele immer drei benachbarte Töne. Beginne jede neue Gruppe einen Ton höher und kehre anschließend in Dreiergruppen zurück.'),bothWays('68 610 57 610 57 58 57 58 510 58 510 47 510 47 49 47 49 410')]
]);
path(tr('Dur · fünf Lagen'),'major',['scale4'],majorLessons);
path(tr('Offene Akkorde'),'open',['chord1'],[
  [tr('A und D wechseln'),tr('Lege drei Finger nebeneinander für A. Forme dann ein Dreieck für D. Beginne beim Wechsel jeweils auf der tiefsten erlaubten Saite.'),'A D A D A D'],
  [tr('E-Dur und E-Moll'),tr('Hebe bei E-Dur nur den Zeigefinger ab. Hör auf den Unterschied zwischen der großen und der kleinen Terz.'),'E Em E Em E Em'],
  [tr('G, C und D verbinden'),tr('Greife jeden Akkord vor dem Anschlag vollständig. Lass bei D die beiden tiefen Saiten aus.'),'G C G D G C D G'],
  [tr('D-Moll und A-Moll'),tr('Setze für D-Moll den Zeigefinger auf die hohe E-Saite, Bund 1. Wechsle dann zu A-Moll und vergleiche die Klangfarbe.'),'D Dm Am Dm D Am']
]);
path(tr('Rhythmus'),'beat',['chord3'],[
  [tr('Viertel im Puls'),tr('Zähle laut bis vier. Spiele auf jede Zahl einen Abschlag und wechsle nach vier Schlägen. Hier zählt die Akkordfolge. Nutze das freie Akkordtraining für den Metronomtest.'),'Em Em Em Em Am Am Am Am'],
  [tr('Achtel im Wechselschlag'),tr('Zähle eins und zwei und drei und vier und. Spiele auf den Zahlen abwärts und dazwischen aufwärts. Die Erkennung prüft die Töne, die Richtung kontrollierst du selbst.'),'40 42 43 42 40 42 43 42'],
  [tr('Sechs Achtel spüren'),tr('Betone den ersten und vierten Ton jeder Gruppe. Zähle zwei Gruppen zu je drei Schlägen. Spiele erst auf Am, dann auf C.'),'50 32 21 42 32 21 53 30 21 42 30 21']
]);
path('Fingerpicking','pick',['solo2'],[
  [tr('Daumen und Finger'),tr('Greife C. Spiele mit dem Daumen den Basston, dann mit Zeige-, Mittel- und Ringfinger die drei dünnen Saiten nacheinander.'),'53 30 21 10 53 30 21 10'],
  [tr('Wechselbass'),tr('Halte Em. Lass den Daumen zwischen tiefer E- und D-Saite pendeln. Zupfe dazwischen mit Zeige- und Mittelfinger.'),'60 30 42 20 60 30 42 20'],
  [tr('Bass über zwei Griffe'),tr('Behalte die Bewegung der Anschlaghand bei. Wechsle nach acht Tönen von C zu Am. Höre auf den neuen Basston.'),'53 30 21 10 42 30 21 10 50 32 21 10 42 32 21 10']
]);
path(tr('Barré und Rock'),'rock',['chord4'],[
  [tr('Kleine und große F-Form'),tr('Beginne mit den vier dünnen Saiten. Rolle den Zeigefinger leicht auf die Seite und erweitere den Barré für das volle F. Löse den Druck zwischen den Versuchen.'),'Fsmall Fsmall F Fsmall F'],
  [tr('Powerchords verschieben'),tr('Spiele Grundton, Quinte und Oktave. Verschiebe die Form als Einheit und dämpfe die drei dünnen Saiten.'),'G5 A5 G5 A5 G5'],
  [tr('Barré auf der A-Saite'),tr('Wechsle vom offenen Am zum H-Moll-Griff zwei Bünde höher. Bm ist die internationale Bezeichnung für H-Moll.'),'Am Bm Am Bm Am Bm']
]);
path('Blues','blues',['scale1'],[
  [tr('Die Blue Note'),tr('Ergänze die A-Moll-Pentatonik zwischen D und E um Es. Das Griffbrett zeigt dafür D♯. Spiele den Übergang in beiden Richtungen.'),bothWays('65 68 55 56 57 45 47')],
  [tr('Drei Septakkorde'),tr('Spiele in A die erste, vierte und fünfte Stufe als Dominantseptakkorde. Lass vor jedem Wechsel alle Saiten kurz verstummen.'),'A7 D7 A7 E7 D7 A7'],
  [tr('Zwölf Takte in A'),tr('Ein Anschlag steht für einen Takt. Zähle vier Schläge pro Griff. Höre auf die Rückkehr zur ersten Stufe und die Spannung im letzten Takt.'),'A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7']
]);
path(tr('Jazz und Harmonie'),'jazz',['blues2'],[
  [tr('Dur mit großer Septime'),tr('Wechsle zwischen C und Cmaj7. Nimm beim zweiten Griff den Zeigefinger von der H-Saite. Vergleiche anschließend Cmaj7 mit C7.'),'C Cmaj7 C Cmaj7 C7 Cmaj7'],
  ['II–V–I in C',tr('Spiele Dm7, G7 und Cmaj7. Achte auf die Spannung des G7 und darauf, wie sie sich mit dem Wechsel zum Cmaj7 löst.'),'Dm7 G7 Cmaj7 Dm7 G7 Cmaj7'],
  [tr('II–V–I in zwei Tonarten'),tr('Wechsle von C-Dur nach G-Dur. Die Funktionen bleiben gleich. Spiele zuerst den jeweiligen Grundton, dann den vollständigen Griff.'),'40 Dm7 63 G7 53 Cmaj7 50 Am7 40 D7 63 Gmaj7']
]);
path(tr('Klangkontrolle'),'sound',['chord1'],[
  [tr('E-Moll Saite für Saite'),tr('Schlage Em an. Behalte den Griff bei und zupfe jede Saite einzeln von dick nach dünn. Wenn eine Saite dumpf klingt, stelle die Finger steiler. Schließe mit dem ganzen Griff.'),'Em 60 52 42 30 20 10 Em'],
  [tr('D-Dur sauber greifen'),tr('Beginne auf der leeren D-Saite. Halte den Griff während der Einzelkontrolle. Prüfe besonders, ob der Ringfinger die dünne E-Saite berührt.'),'D 40 32 23 12 D'],
  [tr('C-Dur ohne Schnarren'),tr('Schlage ab Saite 5 an. Lass den Ringfinger knapp vor dem dritten Bundstäbchen stehen und prüfe jede Saite, bevor du den Griff erneut anschlägst.'),'C 53 42 30 21 10 C'],
  [tr('Ankerfinger bei A, D und E'),tr('Greife A mit dem Zeigefinger auf der G-Saite. Beim Wechsel zu D bleibt er liegen. Für E gleitet er auf derselben Saite einen Bund zurück. Übe erst langsam.'),'AnchorA D AnchorA E AnchorA D E AnchorA']
]);
path(tr('Greifhand'),'gym',['solo1'],[
  [tr('Hammer-ons mit drei Fingern'),tr('Bleib mit Finger 1 im ersten Bund der H-Saite. Zupfe den Startton jedes Paars und setze den nächsten Finger zügig auf. Die App akzeptiert den zweiten Ton ohne erneuten Anschlag.'),'21 22 21 23 21 24'],
  [tr('Pull-offs zum Zeigefinger'),tr('Greife beide Töne eines Paars vorab. Zupfe den höheren Ton und ziehe den Finger leicht quer ab. Der Zeigefinger bleibt in Bund 1. Lass beide Töne gleich lang klingen.'),'24 21 23 21 22 21']
]);
path(tr('Gehörbildung'),'ear',['neck1'],[
  [tr('Leere Saiten hören'),tr('Höre den Referenzton, summe ihn nach und finde die passende leere Saite. Tippe auf ○ oder spiele die Saite. Kopfhörer helfen beim Üben mit Mikrofon.'),'60 50 40 30 20 10',true],
  [tr('Ton auf einer Saite finden'),tr('Spiele den gehörten Ton auf der hohen E-Saite nach. Zur Wahl stehen die leere Saite und die Bünde 1 bis 4. Wiederholtes Anhören kostet keinen Stern.'),'10 11 12 13 14',true],
  ...drills.map((d):[string,string,string]=>[d.title,d.tip,d.options.slice(0,3).flatMap(o=>o.steps).join(' ')])
]);
path(tr('Grundkurs-Finale'),'final',['neck4','solo4','chord4'],[
  [tr('Dein erstes Zusammenspiel'),tr('Spiele erst den Basston, dann den ganzen Griff. Trenne beide Anschläge deutlich und dämpfe vor dem nächsten Basston ab.'),'60 Em 50 Am 53 C 50 Am 60 Em']
]);

path(tr('CAGED & Tonleitern'),'bridge',['caged6','scale6'],[
  [tr('Vom Ton zum Akkord'),tr('Spiele C-Dur bis zur Oktave. Greife am Ziel die D-Form, spiele abwärts und schließe auf der E-Form. Beide Griffe enthalten die Stufen 1, 3 und 5.'),'68 610 57 58 510 47 49 410 C:D 410 49 47 510 58 57 610 68 C:E']
]);

export type Progress=Record<string,number>;
export const passed=1,clean=2,played=4;
export const recommended=(l:Lesson,p:Progress)=>l.requires.every(id=>!!(p[id]&passed));
export const stars=(mask:number)=>Number(!!(mask&passed))+Number(!!(mask&clean))+Number(!!(mask&played));
export function award(l:Lesson,p:Progress,errors:number,hints:number,micOnly:boolean){
  return (p[l.id]||0)|passed|(errors+hints===0?clean:0)|(micOnly?played:0);
}
