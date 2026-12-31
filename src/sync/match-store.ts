import {database,complete} from '../library/database.ts';
import type {Candidate,MatchProvider,Profile} from './matching.ts';
import type {Anchor} from './sync.ts';

const idOf=(p:Profile)=>p.scoreId+'.'+p.recordingId;
export const localMatches:MatchProvider={
  async find(query){
    const tx=(await database()).transaction('matches');
    const request=tx.objectStore('matches').getAll();
    await complete(tx);
    return (request.result as Candidate[]).filter(entry=>entry.id!==idOf(query));
  }
};
export async function indexMatch(profile:Profile,anchors:Anchor[]){
  const id=idOf(profile);
  const tx=(await database()).transaction('matches','readwrite');
  const store=tx.objectStore('matches');
  store.put({...profile,id,anchors},id);
  await complete(tx);
}
