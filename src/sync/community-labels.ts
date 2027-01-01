import {ui} from '../progress/profile.ts';
import {trust,type Feedback} from './community-rating.ts';

export const standingLabel={
  new:ui('No votes yet','Noch keine Stimmen'),
  trusted:ui('Community recommended','Von der Community empfohlen'),
  rated:ui('Rated','Bewertet'),
  low:ui('Hidden by votes','Durch Bewertungen ausgeblendet')
};
export function feedbackText(row:Pick<Feedback,'up'|'down'>){
  const score=Math.round(trust(row)*100);
  return ui('Trust','Vertrauen')+' '+score+' % · +'+row.up+' / −'+row.down;
}
export const trustHint=ui(
  'Trust starts at 50%. Each account has one vote. Three or more negative votes hide a suggestion if they outnumber positive votes at least two to one.',
  'Das Vertrauen startet bei 50 %. Jedes Konto hat eine Stimme. Ab drei negativen Stimmen und mindestens doppelt so vielen negativen wie positiven Stimmen wird ein Vorschlag ausgeblendet.'
);
