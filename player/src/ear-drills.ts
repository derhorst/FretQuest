import {tr} from './i18n.ts';
type Option={answer:string;steps:string[]};
export type Question=Option & {choices:string[];start:number;prompt:string};
type Drill={title:string;tip:string;prompt:string;options:Option[]};
const chord=(name:string,answer=name)=>({answer,steps:[name]});
const intervals=(descending:boolean):Option[]=>[
  [tr('Kleine Terz'),'53'],[tr('Große Terz'),'54'],[tr('Quarte'),'40'],[tr('Quinte'),'42'],[tr('Oktave'),'32']
].map(([answer,step])=>{
  // A2 up to C3, C♯3, D3, E3 or A3.
  const steps=['50',step];
  return {answer,steps:descending?steps.reverse():steps};
});
const scale=['53','40','42','43','30','32','20','21'];
const names=['C','D','E','F','G','A',tr('H'),'C⁺'];
function phrases(patterns:string[]){
  return patterns.map(p=>({steps:[...p].map(i=>scale[+i]),answer:[...p].map(i=>names[+i]).join(' · ')}));
}
export const drills:Drill[]=[
  {title:tr('Intervalle aufwärts'),tip:tr('Der erste Ton ist A. Singe den zweiten Ton nach und schätze den Abstand. Kleine und große Terz liegen drei und vier Halbtöne höher, Quarte fünf, Quinte sieben und Oktave zwölf.'),
    prompt:tr('Welches Intervall steigt an?'),options:intervals(false)},
  {title:tr('Dur oder Moll?'),tip:tr('Achte auf die Terz im zusammen klingenden Griff. Wähle das Tongeschlecht und spiele anschließend den angezeigten Akkord.'),
    prompt:tr('Wie klingt der Akkord?'),options:['A','D','E'].flatMap(n=>[chord(n,tr('Dur')),chord(n+'m',tr('Moll'))])},
  {title:tr('Drei Töne im Ohr'),tip:tr('Die Folge beginnt auf C. Höre auf die Richtung und wähle die passende Folge. Spiele alle drei Töne in der gehörten Reihenfolge.'),
    prompt:tr('Welche drei Töne hörst du?'),options:phrases(['012','021','010','024','020','042'])},
  {title:tr('Intervalle abwärts'),tip:tr('Jetzt ist A der Zielton. Bestimme den Abstand von oben nach unten. Spiele anschließend den höheren Ton zuerst.'),
    prompt:tr('Welches Intervall fällt ab?'),options:intervals(true)},
  {title:tr('Offene Akkorde erkennen'),tip:tr('Höre auf Basston und Terz. Wähle den gesamten Akkordnamen und spiele den Griff in einem Anschlag nach.'),
    prompt:tr('Welcher Akkord erklingt?'),options:['C','G','D','Am','Em','Dm'].map(n=>chord(n))},
  {title:tr('Fünf Töne behalten'),tip:tr('Präge dir die ersten drei und die letzten zwei Töne ein. H steht für das internationale B. C⁺ bezeichnet das höhere C. Du kannst die Folge beliebig oft wiederholen.'),
    prompt:tr('Welche Tonfolge passt?'),options:phrases(['02431','02420','01242','04210','04567','04542','02342','02120'])}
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
