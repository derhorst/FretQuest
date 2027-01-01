import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {getPlatformProxy} from 'wrangler';

// The local review tool has no HTTP routes and cannot access production bindings.
const [command,id]=process.argv.slice(2);
const {env:{DB},dispose}=await getPlatformProxy({remoteBindings:false});
try{
  if(command==='invite'){
    const token=randomBytes(32).toString('hex');
    const member=randomUUID();
    await DB.prepare('INSERT INTO members(id,token_hash) VALUES(?,?)')
      .bind(member,createHash('sha256').update(token).digest('hex')).run();
    console.log('Local member',member);
    console.log('Copy this local key now. Only its digest is stored.');
    console.log(token);
  }else if(command==='queue'){
    const rows=await DB.prepare(`SELECT p.id,p.status,p.duration,json_array_length(p.anchors) AS markers,
      (SELECT count(*) FROM reports r WHERE r.proposal_id=p.id) AS flags
      FROM proposals p WHERE status='pending' OR (status='published' AND EXISTS
        (SELECT 1 FROM reports r WHERE r.proposal_id=p.id)) ORDER BY created_at LIMIT 100`).all();
    console.table(rows.results);
  }else if(command==='inspect'&&id){
    console.log(await DB.prepare('SELECT * FROM proposals WHERE id=?').bind(id).first());
    console.table((await DB.prepare('SELECT reason FROM reports WHERE proposal_id=?').bind(id).all()).results);
  }else if(command==='disable'&&id){
    const result=await DB.prepare('UPDATE members SET disabled=1 WHERE id=?').bind(id).run();
    if(!result.meta.changes)throw Error('Unknown member');
  }else if((command==='publish'||command==='hide')&&id){
    const status=command==='publish'?'published':'hidden';
    const result=await DB.prepare("UPDATE proposals SET status=? WHERE id=? AND status<>'revoked'").bind(status,id).run();
    if(!result.meta.changes)throw Error('Unknown or withdrawn proposal');
    console.log(id,status);
  }else throw Error('Expected invite, queue, inspect ID, publish ID, hide ID or disable MEMBER_ID');
}finally{
  await dispose();
}
