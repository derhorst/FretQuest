import type {Lesson} from './course.ts';
import {heldGrip,lessonMeter,repairPhrase,timedLesson} from './lesson-rhythm.ts';

export type PracticeSpot={
  lesson:Lesson;
  bpm:number;
  errors:number;
  // Original bar in the full score, including earlier rounds.
  bar?:number;
  change?:[string,string];
  grip?:string;
};

// Keep failures local to this attempt. Count the same change in one direction
// across rounds, and different missed beats in the same written bar together.
export function repairPlanner(){
  const spots=new Map<string,PracticeSpot>();
  let worst:PracticeSpot|undefined;
  function add(key:string,bpm:number,errors:number,make:()=>Omit<PracticeSpot,'bpm'|'errors'>){
    if(!errors)return;
    const entry=spots.get(key)??{...make(),bpm,errors:0};
    entry.errors+=errors;
    entry.bpm=Math.max(entry.bpm,bpm);
    spots.set(key,entry);
    if(entry.errors>=2&&(!worst||entry.errors>worst.errors))worst=entry;
    return entry;
  }
  function record(lesson:Lesson,index:number,bpm:number,barOffset=0){
    const {steps,picking}=lesson;
    const {perBar}=lessonMeter(lesson);
    const bar=Math.floor(index/perBar);
    const whole=timedLesson(lesson)||lesson.hold==='bar';
    const grip=heldGrip(lesson,index,perBar);
    const make=()=>({
      lesson:{...lesson,...repairPhrase(lesson,index),rhythm:whole?lesson.rhythm:lesson.rhythm??'quarters'},
      bar:whole?barOffset+bar+1:undefined,grip:whole?undefined:grip
    });
    const from=steps[index-1],to=steps[index];
    if(whole){
      const key=JSON.stringify([lesson.id,bar,steps.slice(bar*perBar,(bar+1)*perBar),picking?.[bar],lesson.strum]);
      const entry=add(key,bpm,1,make);
      // A later failure on beat one needs the preceding bar as well.
      if(entry&&index>0&&index%perBar===0&&entry.lesson.steps.length<=perBar)
        Object.assign(entry,make());
      // The same chord change may also be difficult in several different bars.
      if(!from||from===to||/^\d/.test(from)||/^\d/.test(to))return;
    }
    const change=add(JSON.stringify([from,to,grip]),bpm,1,make);
    if(whole&&change)change.change=[from,to];
  }
  function change(from:string,to:string,bpm:number,errors:number,anchor=false){
    if(!from||from===to)return;
    const steps=[from,to].map(name=>anchor&&name==='A'?'AnchorA':name);
    add(JSON.stringify(steps),bpm,errors,()=>({
      lesson:{id:'change',title:'',path:'',tip:'',requires:[],recall:false,rhythm:'quarters',steps}
    }));
  }
  return {record,change,suggestion:()=>worst};
}

export function startSpot(target:number){
  return {target,bpm:Math.max(30,Math.round(target*.75)),clean:0,done:false};
}
export function spotPass(state:ReturnType<typeof startSpot>,clean:boolean){
  if(state.done)return state;
  if(!clean)return {...state,clean:0};
  if(!state.clean)return {...state,clean:1};
  if(state.bpm<state.target)return {...state,bpm:state.target,clean:0};
  return {...state,clean:2,done:true};
}
