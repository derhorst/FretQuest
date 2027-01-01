import {derived} from 'svelte/store';
import {activeSetlist} from '../progress/setlist.ts';
import {ui} from '../progress/profile.ts';

export const setlistAction=derived(activeSetlist,item=>{
  if(!item)return;
  const {block,session}=item;
  const next=session?.blocks[session.pos+1];
  return {
    label:next?ui('Next · ','Weiter · ')+next.name+' →':ui('Back to setlist','Zurück zur Setlist'),
    detail:next?ui('Up next in your setlist','Als Nächstes in deiner Setlist')+' · '+next.label:
      ui('Today’s setlist','Heutige Setlist')+' · '+block.name
  };
});
