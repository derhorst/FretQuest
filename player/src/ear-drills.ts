import {tr} from './i18n.ts';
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
    prompt:tr('Which phrase matches?'),options:phrases(['02431','02420','01242','04210','04567','04542','02342','02120'])}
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
  const picked=answers.length===2
    ?shuffled([...answers.map(a=>options.find(o=>o.answer===a)!),options.at(-1)!])
    :options.slice(0,3);
  return picked.map((o,i)=>{
    const alternatives=shuffled(answers.filter(a=>a!==o.answer)).slice(0,3);
    return {...o,start:i*o.steps.length,prompt:drill.prompt,choices:shuffled([o.answer,...alternatives])};
  });
}
