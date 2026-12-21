// Read-only private request inbox. This is NOT a worker status feed.
// Only the existing owner-scoped Supabase JWT is used, and only at its issuer.
// No provider credentials, browser writes, public GitHub feed, or fake progress.
export const projectApi='https://vhsrupphzcjkdrusonzh.supabase.co';
const sessionKey='hh-supabase-health-session-v1',rememberKey='hh-health-vault-trusted-device-v332';
const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export function readProjectAccess(session,local,now=Date.now()){
 try{
  const a=JSON.parse(session.getItem(sessionKey)||'null');
  const b=local.getItem(rememberKey)==='yes'?JSON.parse(local.getItem(sessionKey)||'null'):null;
  const x=[a,b].filter(v=>v&&typeof v.access_token==='string'&&v.access_token.length>20&&Number.isFinite(v.expires_at)&&v.expires_at*1000>now+60000).sort((a,b)=>b.expires_at-a.expires_at)[0];
  return x?{token:x.access_token,expiresAt:x.expires_at*1000}:null
 }catch{return null}
}
function validScope(s){
 return s&&typeof s==='object'&&typeof s.name==='string'&&s.name.length<=160&&typeof s.project==='string'&&s.project.length<=160&&
 typeof s.objective==='string'&&s.objective.length<=5000&&s.repository==='zsoltandmonika-cloud/berlet-app'&&s.extraBudgetHuf===0&&
 Array.isArray(s.milestones)&&s.milestones.length>=1&&s.milestones.length<=8&&s.milestones.every(m=>m&&typeof m.id==='string'&&/^M[1-8]$/.test(m.id)&&typeof m.name==='string'&&m.name.length<=160&&typeof m.acceptance==='string'&&m.acceptance.length<=5000)
}
export async function fetchProjectInbox({access,config,fetcher=globalThis.fetch,now=Date.now()}){
 if(!access?.token||access.expiresAt<=now+60000)return {state:'login-required',rows:[]};
 if(config?.supabaseUrl?.replace(/\/$/,'')!==projectApi||typeof config.publishableKey!=='string'||!config.publishableKey)return {state:'unavailable',rows:[]};
 const url=projectApi+'/rest/v1/sho_mc_project_requests?select=request_id,scope,scope_sha256,state,status_note,revision,updated_at,runtime_mission_id&order=created_at.desc&limit=20';
 const r=await fetcher(url,{headers:{apikey:config.publishableKey,Authorization:'Bearer '+access.token},cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
 if(r.status===401||r.status===403)return {state:'login-required',rows:[]};
 if(!r.ok)throw Error('PROJECT_INBOX_UNAVAILABLE');
 const rows=await r.json();
 if(!Array.isArray(rows)||rows.length>20||rows.some(x=>!x||!/^MC-[A-Z0-9-]{1,48}$/.test(x.request_id)||!validHash(x.scope_sha256)||!validScope(x.scope)||x.scope.requestId!==x.request_id||!Number.isSafeInteger(x.revision)||!['draft','accepted','approved','running','paused','blocked','completed','stopped'].includes(x.state)))throw Error('PROJECT_INBOX_PROTOCOL_INVALID');
 return {state:'ready',rows}
}
export function mountProjectInbox(){
 if(document.getElementById('mc-project-inbox'))return;
 const view=document.getElementById('home-view'),projects=document.getElementById('projects-view'),lang=document.getElementById('language');
 if(!view||!projects)return;
 const tr=(hu,en)=>lang?.value==='en'?en:hu;
 const make=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
 const card=make('section',undefined,'card fields');card.id='mc-project-inbox';
 const title=make('h2'),note=make('p',undefined,'empty-note'),list=make('div',undefined,'stack');note.setAttribute('role','status');
 const refresh=make('button');refresh.type='button';
 card.append(title,note,list,refresh);view.append(card);
 const pc=make('section',undefined,'card fields');pc.id='mc-project-inbox-link';const pt=make('h2'),pnote=make('p',undefined,'empty-note'),go=make('button');go.type='button';pc.append(pt,pnote,go);projects.prepend(pc);
 go.addEventListener('click',()=>{document.querySelector('.global-nav [data-view="home"]')?.click();card.scrollIntoView({block:'start'})});
 let latest={state:'loading',rows:[]},busy=false,seq=0;
 const read=()=>readProjectAccess(sessionStorage,localStorage);
 function render(){
  title.textContent=pt.textContent=tr('Beérkezett projektek · privát','Incoming projects · private');refresh.textContent=tr('Frissítés','Refresh');go.textContent=tr('Beérkezett projektek megtekintése','View incoming projects');
  const state=latest.state,rows=latest.rows;
  note.textContent=state==='ready'?(rows.length?tr('A tényleges privát nyilvántartásból. Az átadás nem jelent automatikus indítást.','From the real private registry. Intake does not start execution.'):tr('Nincs beérkezett projekt.','No incoming projects.')):state==='login-required'?tr('A privát projektlista a SHO tulajdonosi Vault-belépés után érhető el.','Sign into your SHO owner Vault to access private projects.'):state==='loading'?tr('Beolvasás…','Loading…'):tr('A privát projektlista nem elérhető.','Private project inbox unavailable.');
  pnote.textContent=state==='ready'?rows.length+' '+tr('beérkezett projekt','incoming projects'):note.textContent;
  list.replaceChildren();
  for(const x of rows){
   const item=make('article',undefined,'card fields'),details=make('details'),summary=make('summary',tr('Hatókör és mérföldkövek','Scope and milestones')),milestones=make('ol');
   item.append(make('strong',x.request_id+' · '+x.scope.name),make('small',x.scope.project+' · '+x.scope.milestones.length+' '+tr('mérföldkő','milestones')+' · 0 Ft '+tr('extra keret','extra budget')));
   const status=x.state==='draft'?tr('Rögzítve · végrehajtómotorra vár','Registered · awaiting project executor'):tr('Nyilvántartott állapot: ','Registry state: ')+x.state;
   item.append(make('p',status,'notice'));
   details.append(summary,make('p',x.scope.objective));
   for(const m of x.scope.milestones){const li=make('li');li.append(make('strong',m.id+' · '+m.name),make('p',m.acceptance));milestones.append(li)}
   details.append(milestones,make('small','SHA-256 '+x.scope_sha256));item.append(details);list.append(item)
  }
  refresh.disabled=busy;
 }
 async function load(){
  if(document.hidden||busy)return;
  busy=true;const n=++seq,a=read();render();
  try{
   const result=await fetchProjectInbox({access:a,config:window.HH_CENTRAL_VAULT});
   if(n===seq&&read()?.token===a?.token)latest=result;
  }catch{if(n===seq)latest={state:'unavailable',rows:[]}}
  finally{busy=false;render()}
 }
 function invalidate(){seq++;latest={state:'loading',rows:[]};render();if(!busy)void load()}
 refresh.addEventListener('click',load);lang?.addEventListener('change',()=>queueMicrotask(render));
 for(const name of ['healthhub:central-auth-changed','storage'])window.addEventListener(name,invalidate);
 window.addEventListener('pagehide',()=>{seq++;latest={state:'loading',rows:[]};render()});
 window.addEventListener('pageshow',load);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load()});
 setInterval(()=>{if(!document.hidden)void load()},30000);
 render();void load()
}
