import {tr} from '../i18n/i18n.ts';
type Option={answer:string;steps:string[]};
export type Question=Option & {choices:string[];start:number;prompt:string};
type Drill={title:string;tip:string;prompt:string;options:Option[]};
const chord=(name:string,answer=name)=>({answer,steps:[name]});
const intervals=(descending:boolean):Option[]=>[
  [tr('Minor third'),'53'],[tr('Major third'),'54'],[tr('Perfect fourth'),'40'],[tr('Perfect fifth'),'42'],[tr('Octave'),'32']
].map(([answer,step])=>{
  // A2 up to C3, C♯3, D3, E3 or A3.
  const steps=['50',step];
  return {answer,steps:descending?steps.reverse():steps};
});
const scale=['53','40','42','43','30','32','20','21'];
const names=['C','D','E','F','G','A',tr('B'),'C⁺'];
function phrases(patterns:string[]){
  return patterns.map(p=>({steps:[...p].map(i=>scale[+i]),answer:[...p].map(i=>names[+i]).join(' · ')}));
}
export const drills:Drill[]=[
  {title:tr('Ascending intervals'),tip:tr('The first note is A. Sing the second note and estimate the distance. Minor and major thirds span 3 and 4 semitones, a fourth 5, a fifth 7 and an octave 12.'),
    prompt:tr('Which ascending interval do you hear?'),options:intervals(false)},
  {title:tr('Major or minor?'),tip:tr('Listen to the third in the chord. Choose major or minor and then play the chord.'),
    prompt:tr('What type of chord do you hear?'),options:['A','D','E'].flatMap(n=>[chord(n,tr('Major')),chord(n+'m',tr('Minor'))])},
  {title:tr('Three-note phrases'),tip:tr('The phrase starts on C. Listen for the direction, select the matching phrase and play it back.'),
    prompt:tr('Which three notes do you hear?'),options:phrases(['012','021','010','024','020','042'])},
  {title:tr('Descending intervals'),tip:tr('This time the phrase ends on A. Identify the interval from top to bottom and play it back.'),
    prompt:tr('Which descending interval do you hear?'),options:intervals(true)},
  {title:tr('Recognize open chords'),tip:tr('Listen for the bass note and the third. Choose the chord name and play the chord.'),
    prompt:tr('Which chord do you hear?'),options:['C','G','D','Am','Em','Dm'].map(n=>chord(n))},
  {title:tr('Remember five notes'),tip:tr('Memorize the first three notes and then the last two. Choose the matching phrase and play it back.'),
    prompt:tr('Which phrase matches?'),options:phrases(['02431','02420','01242','04210','04567','04542','02342','02120'])},
  {title:tr('Higher, lower or the same?'),
    tip:tr('Hum the first note. Does the second go up, go down or stay put? Choose the direction, then play both notes.'),
    prompt:tr('Where does the second note go?'),
    options:['12','13','14'].flatMap((step,i)=>[
      {answer:tr('Higher'),steps:[step,'1'+(i+4)]},
      {answer:tr('Lower'),steps:[step,'1'+i]},
      {answer:tr('Same pitch'),steps:[step,step]}
    ])},
  {title:tr('One fret or two?'),
    tip:tr('A semitone spans one fret, a whole tone spans two. Listen for the smaller or larger step, then play it on the high e string.'),
    prompt:tr('How big is the step?'),
    options:[0,1,2].flatMap(fret=>[
      {answer:tr('Semitone'),steps:['1'+fret,'1'+(fret+1)]},
      {answer:tr('Whole tone'),steps:['1'+fret,'1'+(fret+2)]}
    ])},
  {title:tr('Trace the melody'),
    tip:tr('Trace three notes in the air with your finger. Does the line keep going or turn at the middle note? Pick the shape and play it back.'),
    prompt:tr('Which shape fits the melody?'),
    options:[
      {answer:tr('Up · up'),steps:['40','42','43']},
      {answer:tr('Up · down'),steps:['40','42','40']},
      {answer:tr('Down · up'),steps:['40','53','40']},
      {answer:tr('Down · down'),steps:['40','53','52']}
    ]},
  {title:tr('The moving note in A'),
    tip:tr('The bass stays on A. Listen to the B string. Open B gives Asus2, C♯ at fret 2 gives A major and D at fret 3 gives Asus4. Name the chord and strum it.'),
    prompt:tr('Which A chord is it?'),
    options:['Asus2','A','Asus4'].map(n=>chord(n))},
  {title:tr('Hear a chord change'),
    tip:tr('Listen to the lowest note of each chord first. Then listen again for major or minor. Choose the order and strum both chords.'),
    prompt:tr('Which two chords do you hear in order?'),
    options:[['Em','C'],['C','Em'],['G','D'],['D','G'],['Em','G'],['G','Em']].map(steps=>({steps,answer:steps.join(' → ')}))},
  {title:tr('Major and minor arpeggios'),
    tip:tr('An arpeggio plays chord tones one at a time. Listen from the root to the middle note. Four semitones mean major, three mean minor. Play all three notes separately.'),
    prompt:tr('Is this broken triad major or minor?'),
    options:[
      ['50','53','54','42'], ['53','41','42','30'], ['40','43','44','32']
    ].flatMap(([root,minor,major,fifth])=>[
      {answer:tr('Major'),steps:[root,major,fifth]},
      {answer:tr('Minor'),steps:[root,minor,fifth]}
    ])},
  {title:tr("Major or dominant seventh?"),
    tip:tr("Listen for a note a whole step below the root in the next octave. In A7 that is G. Choose the chord type, then find that note inside the shape as you play."),
    prompt:tr("Which kind of chord did you hear?"),
    options:['A','D','E','G'].flatMap(root=>[chord(root,tr('Major')),chord(root+'7',tr("Dominant seventh"))])},
  {title:tr("Which inversion do you hear?"),
    tip:tr("Listen to the two gaps from low to high. A major third followed by a minor third means root position. A fourth at the top means first inversion, a fourth at the bottom means second inversion."),
    prompt:tr("How is this major triad arranged?"),
    options:[
      {answer:tr("Root position"),steps:['35','25','13']},
      {answer:tr("First inversion"),steps:['39','28','18']},
      {answer:tr("Second inversion"),steps:['30','21','10']},
      {answer:tr("Root position"),steps:['45','34','23']},
      {answer:tr("First inversion"),steps:['34','23','13']},
      {answer:tr("Second inversion"),steps:['37','28','17']}
    ]}
];
function shuffled<T>(items:T[]){
  const copy=items.slice();
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
export function questions(id:string):Question[]{
  if(!/^ear\d+$/.test(id))return [];
  const drill=drills[Number(id.slice(3))-3];
  if(!drill)return [];
  const answers=[...new Set(drill.options.map(o=>o.answer))];
  const options=shuffled(drill.options);
  // Always include contrasting answers, without repeating the exact same example.
  const selected=shuffled(answers).slice(0,3).map(a=>options.find(o=>o.answer===a)!);
  if(selected.length<3)selected.push(options.find(o=>!selected.includes(o))!);
  const picked=shuffled(selected);
  return picked.map((o,i)=>{
    const alternatives=shuffled(answers.filter(a=>a!==o.answer)).slice(0,3);
    return {...o,start:i*o.steps.length,prompt:drill.prompt,choices:shuffled([o.answer,...alternatives])};
  });
}

// Derive the explanation from the pitches that were actually played.
export function explainSound(groups:readonly (readonly number[])[],name:(midi:number)=>string){
  if(groups.length===1){
    const tones=[...new Set(groups[0].map(name))];
    return tr('Chord tones')+' · '+tones.join(' – ');
  }
  if(groups.some(g=>g.length>1)){
    return tr('Bass notes')+' · '+groups.map(g=>name(Math.min(...g))).join(' → ');
  }
  const pitches=groups.map(g=>g[0]);
  const gaps=pitches.slice(1).map((n,i)=>n-pitches[i]);
  if(gaps.every(n=>n===0))return tr('Both notes are the same pitch. Pick the string twice.');
  const distances=gaps.map(n=>n>0?'+'+n:String(n)).join(' / ');
  return pitches.map(name).join(' → ')+' · '+tr('Semitones between notes')+' '+distances;
}
