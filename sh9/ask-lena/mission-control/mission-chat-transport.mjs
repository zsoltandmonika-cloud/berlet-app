// CR-023 private chat transport. No native ChatGPT history, no service key,
// no activation from this module. Caller supplies a verified owner SDK session.
const missions=new Set(['MC-001','MC-002','MC-003']);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0&&[...x].length<=4000&&new TextEncoder().encode(x).length<=16000;
const fields='owner_id,mission_id,message_id,sender,body,reply_to,created_at';
export function validateChatRow(r,ownerId,missionId){
 if(!r||!uuid(ownerId)||!missions.has(missionId)||r.owner_id!==ownerId||r.mission_id!==missionId||!uuid(r.message_id)||!text(r.body)||!Number.isFinite(Date.parse(r.created_at)))return null;
 if(r.sender==='user'?r.reply_to!==null:(!['assistant','error'].includes(r.sender)||!uuid(r.reply_to)))return null;
 return {owner_id:r.owner_id,mission_id:r.mission_id,message_id:r.message_id,sender:r.sender,body:r.body,reply_to:r.reply_to,created_at:r.created_at};
}
export function createChatTransport(client,ownerId,missionId){
 if(!uuid(ownerId)||!missions.has(missionId)||typeof client?.from!=='function'||typeof client?.channel!=='function'||typeof client?.removeChannel!=='function')throw Error('CHAT_AUTH_REQUIRED');
 const table=()=>client.from('sho_mc_chat_messages');
 const scoped=()=>table().select(fields).eq('owner_id',ownerId).eq('mission_id',missionId);
 const check=r=>validateChatRow(r,ownerId,missionId);
 return {
  async history(){
   const {data,error}=await scoped().order('created_at',{ascending:false}).order('message_id',{ascending:false}).limit(100);
   if(error||!Array.isArray(data)||data.some(r=>!check(r)))throw Error('CHAT_HISTORY_UNAVAILABLE');
   return data.map(check).reverse();
  },
  async send({id,body}){
   if(!uuid(id)||!text(body))throw Error('CHAT_INVALID_MESSAGE');
   const value=body.trim();
   // If receipt is lost, check the exact id. Never create a new id on retry.
   const prior=await scoped().eq('message_id',id).maybeSingle();
   if(prior.error)throw Error('CHAT_RECEIPT_UNAVAILABLE');
   if(prior.data){const r=check(prior.data);if(r?.sender==='user'&&r.body===value)return r;throw Error('CHAT_ID_CONFLICT')}
   const {data,error}=await table().insert({mission_id:missionId,message_id:id,body:value}).select(fields).single();
   if(!error&&check(data)?.sender==='user'&&data.message_id===id&&data.body===value)return check(data);
   const receipt=await scoped().eq('message_id',id).maybeSingle();
   if(!receipt.error&&receipt.data){const r=check(receipt.data);if(r?.sender==='user'&&r.body===value)return r;throw Error('CHAT_ID_CONFLICT')}
   throw Error('CHAT_SEND_UNCONFIRMED');
  },
  subscribe(receive,state){
   const channel=client.channel('sho-mc-chat-'+missionId).on('postgres_changes',{event:'INSERT',schema:'public',table:'sho_mc_chat_messages',filter:'owner_id=eq.'+ownerId},p=>{
    const row=check(p.new);if(row)receive(row);
   }).subscribe(state);
   return ()=>{void client.removeChannel(channel)};
  }
 };
}
export function mergeChatRows(oldRows,newRows,ownerId,missionId){
 const result=new Map();
 for(const r of [...oldRows,...newRows]){
  const row=validateChatRow(r,ownerId,missionId);if(!row)throw Error('CHAT_INVALID_ROW');
  const prior=result.get(row.message_id);
  if(prior&&JSON.stringify(prior)!==JSON.stringify(row))throw Error('CHAT_ROW_CONFLICT');
  result.set(row.message_id,row);
 }
 return [...result.values()].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.message_id.localeCompare(b.message_id)).slice(-100);
}
export function messageStatus(row,rows){
 if(row.sender!=='user')return row.sender;
 const reply=rows.find(r=>r.owner_id===row.owner_id&&r.mission_id===row.mission_id&&r.reply_to===row.message_id&&['assistant','error'].includes(r.sender));
 return reply?(reply.sender==='assistant'?'answered':'error'):'queued';
}
