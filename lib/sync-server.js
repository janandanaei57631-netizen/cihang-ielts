export const stateTag=(userId,revision)=>'"'+encodeURIComponent(userId)+':'+revision+'"';
export function matchesStateTag(header,expected){
 return typeof header==='string'&&header.split(',').some(value=>{const tag=value.trim();return tag==='*'||tag.replace(/^W\//,'')===expected;});
}
function splitState(state){
 const json=JSON.stringify(state),chunks=[];
 for(let start=0;start<json.length;){let end=Math.min(start+200000,json.length);const code=json.charCodeAt(end-1);if(end<json.length&&code>=0xD800&&code<=0xDBFF)end++;chunks.push(json.slice(start,end));start=end;}
 return chunks;
}
export async function readState(db,userId,freshState){
 const initial=JSON.stringify(freshState()),now=new Date().toISOString();
 await db.prepare('INSERT OR IGNORE INTO learner_state(user_id,state_json,revision,updated_at,write_token) VALUES(?,?,0,?,?)').bind(userId,initial,now,'').run();
 // One joined query keeps the header and chunks on the same committed snapshot.
 const result=await db.prepare('SELECT s.state_json,s.revision,s.updated_at,c.chunk_index,c.chunk_json FROM learner_state AS s LEFT JOIN learner_state_chunks AS c ON c.user_id=s.user_id AND c.write_token=s.write_token WHERE s.user_id=? ORDER BY c.chunk_index').bind(userId).all();
 const rows=result.results,head=rows[0];if(!head)throw Error('账号记录暂时无法读取');
 const stored=JSON.parse(head.state_json);
 let state=stored;
 if(stored.format==='chunks-v1'){
  if(rows.length!==stored.count||rows.some((r,i)=>r.chunk_index!==i||typeof r.chunk_json!=='string'))throw Error('记录读取不完整，请重新同步');
  state=JSON.parse(rows.map(r=>r.chunk_json).join(''));
 }
 return {state,revision:head.revision,updatedAt:head.updated_at};
}
export async function commitOperations(db,userId,events,freshState,applyOperation){
 for(let attempt=0;attempt<8;attempt++){
  const current=await readState(db,userId,freshState);
  const marks=events.map(()=>'?').join(',');
  const prior=await db.prepare(`SELECT event_id FROM sync_events WHERE user_id=? AND event_id IN (${marks})`).bind(userId,...events.map(e=>e.id)).all();
  const acknowledged=new Set(prior.results.map(r=>r.event_id)),pending=events.filter(e=>!acknowledged.has(e.id));
  if(!pending.length)return {...current,acknowledged:events.map(e=>e.id)};
  if(pending.some(e=>e.type==='restore'&&e.baseRevision!==current.revision))throw Error('另一设备已更新记录，请同步后重新选择恢复版本');
  for(const event of pending)applyOperation(current.state,event);
  const token=crypto.randomUUID(),now=new Date().toISOString(),chunks=splitState(current.state);
  const batch=[db.prepare('UPDATE learner_state SET state_json=?,revision=revision+1,updated_at=?,write_token=? WHERE user_id=? AND revision=?').bind(JSON.stringify({format:'chunks-v1',count:chunks.length}),now,token,userId,current.revision)];
  for(let i=0;i<chunks.length;i++)batch.push(db.prepare('INSERT INTO learner_state_chunks(user_id,chunk_index,write_token,chunk_json) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM learner_state WHERE user_id=? AND write_token=?) ON CONFLICT(user_id,chunk_index) DO UPDATE SET write_token=excluded.write_token,chunk_json=excluded.chunk_json').bind(userId,i,token,chunks[i],userId,token));
  batch.push(db.prepare('DELETE FROM learner_state_chunks WHERE user_id=? AND chunk_index>=? AND EXISTS(SELECT 1 FROM learner_state WHERE user_id=? AND write_token=?)').bind(userId,chunks.length,userId,token));
  for(const e of pending)batch.push(db.prepare('INSERT OR IGNORE INTO sync_events(user_id,event_id,created_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM learner_state WHERE user_id=? AND write_token=?)').bind(userId,e.id,now,userId,token));
  const result=await db.batch(batch);
  if(result[0].meta.changes===1)return {state:current.state,revision:current.revision+1,updatedAt:now,acknowledged:events.map(e=>e.id)};
 }
 throw Error('多个设备同时更新，请稍后重试。你的未同步操作仍在当前页面中。');
}
