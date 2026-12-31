const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const P='sho_connect_one_private.budy_mail_preferences', C='sho_connect_one_private.connections';
export function projectBudyPreferences(value){
 if(!value||Object.keys(value).sort().join(',')!=='accountIds,enabled,sound'||typeof value.enabled!=='boolean'||typeof value.sound!=='boolean'||!Array.isArray(value.accountIds)||value.accountIds.length>100||value.accountIds.some(id=>typeof id!=='string'||!uuid.test(id)))throw Error('invalid_notification_binding');
 const accountIds=value.accountIds.map(x=>x.toLowerCase());
 if(new Set(accountIds).size!==accountIds.length)throw Error('invalid_notification_binding');
 return {enabled:value.enabled,sound:value.sound,accountIds:accountIds.sort()};
}
export function createBudyPreferences({pool,authorizeProfile}){
 const scope=async(session,profile,signal)=>{
  if(!['z','m'].includes(profile))throw Error('unauthorized_profile');
  const a=await authorizeProfile(session,profile);
  if(signal?.aborted||!uuid.test(a?.id??'')||!uuid.test(a?.sessionId??''))throw Error('unauthorized_profile');
  return a;
 };
 const filter=async(owner,profile,prefs)=>{
  const r=await pool.query("SELECT connection_id::text AS id FROM "+C+" WHERE owner_id=$1 AND profile=$2 AND status='active' AND connection_id=ANY($3::uuid[])",[owner,profile,prefs.accountIds]);
  const active=new Set(r.rows.map(x=>x.id));return {...prefs,accountIds:prefs.accountIds.filter(x=>active.has(x))};
 };
 const read=async(owner,profile)=>{
  const r=await pool.query('SELECT enabled,sound,account_ids AS "accountIds" FROM '+P+' WHERE owner_id=$1 AND profile=$2',[owner,profile]);
  return filter(owner,profile,projectBudyPreferences(r.rows[0]??{enabled:false,sound:true,accountIds:[]}));
 };
 return Object.freeze({
  async settings({session,profile,preferences,signal}){
   const a=await scope(session,profile,signal);
   const ensure=async()=>{const b=await scope(session,profile,signal);if(a.id!==b.id||a.sessionId!==b.sessionId)throw Error('unauthorized_profile')};
   if(preferences!==undefined){
    const prefs=projectBudyPreferences(preferences),allowed=await filter(a.id,profile,prefs);
    if(allowed.accountIds.length!==prefs.accountIds.length)throw Error('connection_not_found');
    await ensure();
    await pool.query('INSERT INTO '+P+'(owner_id,profile,enabled,sound,account_ids) VALUES($1,$2,$3,$4,$5::uuid[]) ON CONFLICT(owner_id,profile) DO UPDATE SET enabled=EXCLUDED.enabled,sound=EXCLUDED.sound,account_ids=EXCLUDED.account_ids',[a.id,profile,prefs.enabled,prefs.sound,prefs.accountIds]);
   }
   const result=await read(a.id,profile);await ensure();return result;
  },
  async indicator({session,profile,eventId,signal,resolveEvent}){
   const a=await scope(session,profile,signal);
   const event=await resolveEvent({session,profile,eventId,signal});
   if(event.profile!==profile||!uuid.test(event.connectionId??''))throw Error('unauthorized_profile');
   const prefs=await read(a.id,profile);
   const last=await scope(session,profile,signal);
   if(last.id!==a.id||last.sessionId!==a.sessionId)throw Error('unauthorized_profile');
   const enabled=prefs.enabled&&prefs.accountIds.includes(event.connectionId.toLowerCase());
   return {enabled,sound:enabled&&prefs.sound};
  }
 });
}
