/* Native grants are mandatory. Automatic repair never requests or renews consent. */
(function(w){
 'use strict';
 const owners=['zsolt','monika'],name=p=>p==='monika'?'Mónika':'Zsolt';
 const path='/HealthHub/orchestrator/';
 function plan(rows,cloud,mode='manual'){
  if(!['manual','auto',...owners].includes(mode))return [];
  const jobs=[];
  if(rows.registry!=='ok'||rows.google!=='ok'||rows.dropbox!=='ok'||rows.vault!=='ok')return jobs;
  for(const p of owners){
   const a=cloud?.reports?.[p],id=cloud?.ids?.[p],scopes=[];
   if(!/^android-[a-zA-Z0-9-]{1,83}$/.test(id)||rows['remote'+p]!=='ok'||!a?.remoteAdminAllowed||
      !Number.isInteger(a.buildCode)||a.buildCode<38||!Array.isArray(a.capabilities))continue;
   if(owners.includes(mode)){
    if(mode===p&&rows['gps'+p]==='stopped'&&a.familyGuardNativeGpsActive===false&&
       a.familyGuardGpsAutoRestarts===false&&a.capabilities.includes('gps_resume_request'))
      jobs.push({p,id,scopes:['gps_resume_request']});
    continue;
   }
   if(mode==='auto'&&(rows['gps'+p]!=='stopped'||a.familyGuardNativeGpsActive!==false))continue;
   if(['stopped','stale'].includes(rows['gps'+p])&&a.familyGuardGpsAutoRestarts===true&&
      a.familyGuardBackgroundPermission===true&&!['stopping','revoked','not-selected-in-device-registry'].includes(a.familyGuardUploadStatus)&&
      a.capabilities.includes('gps_repair'))scopes.push('gps_repair');
   if(mode==='manual'&&rows['health'+p]==='stale'&&a.capabilities.includes('health'))scopes.push('health');
   if(scopes.length)jobs.push({p,id,scopes});
  }
  return jobs;
 }
 function credentials(){
  const local=w.localStorage;
  if(local.getItem('hh-dropbox-readonly-reconcile-v1')||local.getItem('hh-dropbox-pkce-v2'))return null;
  const t=JSON.parse(local.getItem('hh-dropbox-token-v2')||'null');
  return t?.access_token&&t.refresh_token&&Number(t.expires_at)>Date.now()+15000?t.access_token:null;
 }
 async function enqueue(job,token,signal,operation){
  const {p,id,scopes}=job,commandPath=path+'commands/'+id+'.json';
  const headers={Authorization:'Bearer '+token};
  const get=async file=>{
   const r=await w.fetch('https://content.dropboxapi.com/2/files/download',{method:'POST',signal,cache:'no-store',
    headers:{...headers,'Dropbox-API-Arg':JSON.stringify({path:file})}});
   if(r.status===409&&(await r.json()).error?.path?.['.tag']==='not_found')return null;
   if(!r.ok)throw Error('read');
   return {body:await r.json(),rev:JSON.parse(r.headers.get('Dropbox-API-Result')||'{}').rev};
  };
  const existing=await get(commandPath);
  let mode='add';
  if(existing){
   const old=existing.body;
   if(old.schema!=='healthhub.orchestrator.command/1'||old.targetDeviceId!==id||old.profileScope!==p||
      !old.commandId||!existing.rev||!Number.isFinite(Date.parse(old.expiresAt)))return 'blocked';
   const last=(await get(path+'status/'+id+'.json'))?.body;
   const same=last?.deviceId===id&&last?.commandId===old.commandId&&last?.profileScope===p;
   if(same&&last.state==='running')return 'busy';
   if(Date.parse(old.expiresAt)>Date.now()&&(!same||!['done','partial','expired','rejected','failed'].includes(last.state)))return 'busy';
   if(operation!=='manual'&&old.scopes?.includes(scopes[0])&&Date.now()-Date.parse(old.issuedAt)<1800000)return 'cooldown';
   if(Date.now()-Date.parse(old.issuedAt)<60000)return 'busy';
   mode={'.tag':'update',update:existing.rev};
  }
  if(signal.aborted||credentials()!==token)return 'blocked';
  const now=Date.now(),cmd={schema:'healthhub.orchestrator.command/1',commandId:'cc-'+w.crypto.randomUUID(),
   targetDeviceId:id,profileScope:p,scopes,issuedAt:new Date(now).toISOString(),
   expiresAt:new Date(now+30*60000).toISOString(),requestedBy:'web-central-connect',state:'pending'};
  const r=await w.fetch('https://content.dropboxapi.com/2/files/upload',{method:'POST',signal,cache:'no-store',
   headers:{...headers,'Content-Type':'application/octet-stream',
    'Dropbox-API-Arg':JSON.stringify({path:commandPath,mode,autorename:false,strict_conflict:true,mute:true})},
   body:JSON.stringify(cmd)});
  return r.ok?'queued':r.status===409?'busy':'blocked';
 }
 async function repair(rows,b,readAgain,signal,mode='manual'){
  const jobs=plan(rows,b,mode);
  if(!jobs.length||signal.aborted)return [];
  const token=credentials();
  if(!token)return jobs.map(j=>({...j,status:'blocked'}));
  const labels=jobs.map(j=>name(j.p)+' · '+j.scopes.map(s=>s==='health'?'egészségadatok szinkronja':'engedélyezett GPS helyreállítása').join(' + '));
  const healthOnly=jobs.every(j=>j.scopes.length===1&&j.scopes[0]==='health');
  if(mode==='manual'&&!healthOnly&&!w.confirm('Elküldöd a következő kéréseket?\n\n'+labels.join('\n')+'\n\nA telefonok később válaszolhatnak.'))return jobs.map(j=>({...j,status:'declined'}));
  const check=await readAgain();
  const fresh=plan(check.rows,check.b,mode);
  return Promise.all(jobs.map(async j=>{
   if(signal.aborted||!fresh.some(k=>k.p===j.p&&k.id===j.id&&k.scopes.join()===j.scopes.join()))return {...j,status:'changed'};
   try{return {...j,status:await enqueue(j,token,signal,mode)}}catch(_){return {...j,status:'uncertain'}}
  }));
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={plan,repair};
 else {
  w.shoFixAll=repair;
  w.shoGpsRequestAvailable=(rows,b,p)=>owners.includes(p)&&plan(rows,b,p).length===1;
 }
})(typeof window==='undefined'?null:window);
