import type {Lesson,Progress} from '../course/course.ts';
import {grades,lessonLocation,ordered} from '../course/lesson-map.ts';

/** Pick different lessons for each activity, starting in the player's current level. */
export function setlistLessons(next:Lesson,progress:Progress,due?:Lesson){
  const level=lessonLocation(next).level;
  const nearby=grades.slice(0,level).reverse().flatMap(g=>g.lessons);
  const used=new Set([next.id]);
  function choose(pool:Lesson[]){
    const available=pool.filter(l=>!used.has(l.id));
    const choice=available.find(l=>!progress[l.id])??available[0];
    used.add(choice.id);
    return choice;
  }
  const review=due&&due.id!==next.id?due:undefined;
  const warmup=review??ordered.find(l=>l.id===(next.id==='basics1'?'start1':'basics1'))!;
  used.add(warmup.id);
  const ear=choose(ordered.filter(l=>l.id.startsWith('ear')));
  const rhythm=choose(nearby.filter(l=>/^(beat|time|roll|shuffle|study|voicing|barre|phrase)/.test(l.id)));
  const technique=choose(nearby.filter(l=>/^(start|neck|basics|sound|check|pick|gym|technique|scale|major|link|bridge|lines)/.test(l.id)));
  return {warmup,review,ear,rhythm,technique};
}
