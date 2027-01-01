import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {getPlatformProxy} from 'wrangler';

// The local membership tool has no HTTP routes and cannot access production bindings.
const [command,id]=process.argv.slice(2);
const {env:{DB},dispose}=await getPlatformProxy({remoteBindings:false});
try{
  if(command==='invite'){
    const token=randomBytes(32).toString('hex');
    const member=randomUUID();
    await DB.batch([
      DB.prepare('INSERT INTO members(id,token_hash) VALUES(?,?)')
        .bind(member,createHash('sha256').update(token).digest('hex')),
      DB.prepare("INSERT INTO admin_events(actor,action,target,reason) VALUES('local-cli','invite',?,'Local invitation')").bind(member)
    ]);
    console.log('Local member',member);
    console.log('Copy this local key now. Only its digest is stored.');
    console.log(token);
  }else if(command==='disable'&&id){
    const result=await DB.prepare(`INSERT INTO admin_events(actor,action,target,reason)
      SELECT 'local-cli','block',id,'Local CLI' FROM members WHERE id=? AND disabled=0 AND subject_hash IS NULL`).bind(id).run();
    if(!result.meta.changes)throw Error('Unknown member');
  }else throw Error('Expected invite or disable MEMBER_ID');
}finally{
  await dispose();
}
