// Shared Calendar/Mail recipient suggestions. Only consume rows obtained by
// the authenticated caller for its current owner, session and authorized accounts.
// No network, persistence, contact import, or automatic participant selection.
const PROFILE=new Set(['z','m']);
const PROVIDERS=new Set(['gmail','outlook','m365']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADDRESS=/^[^\s<>(),;:"\\@\x00-\x1f\x7f]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/;
export function recipientAddress(value){
 if(typeof value!=='string')return null;
 const s=value.trim();
 if(s.length>254||!ADDRESS.test(s)||s.split('@')[0].length>64||
   s.split('@')[0].startsWith('.')||s.split('@')[0].endsWith('.')||s.includes('..'))return null;
 return s;
}
const key=s=>s.toLowerCase();
const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').trim().replace(/\s+/g,' ');
function safeName(v){return typeof v==='string'&&!/[\x00-\x1f\x7f]/.test(v)?v.trim().slice(0,120):''}
function binding(input){
 if(!input||!PROFILE.has(input.profile)||!UUID.test(input.ownerId??'')||!UUID.test(input.sessionId??'')||!Array.isArray(input.accounts)||input.accounts.length>100)throw Error('invalid_recipient_scope');
 const accounts=new Set();
 for(const a of input.accounts){
  if(!a||a.profile!==input.profile||a.status!=='active'||!PROVIDERS.has(a.provider)||!UUID.test(a.connectionId??''))throw Error('invalid_recipient_scope');
  accounts.add(a.provider+':'+a.connectionId);
 }
 return {profile:input.profile,ownerId:input.ownerId,sessionId:input.sessionId,accounts};
}
function allowed(r,s){
 return r&&r.profile===s.profile&&r.ownerId===s.ownerId&&r.sessionId===s.sessionId&&s.accounts.has(r.provider+':'+r.connectionId);
}
function row(r,s,now){
 if(!allowed(r,s))return null;
 const email=recipientAddress(r.email);
 if(!email||!['history','contact'].includes(r.source))return null;
 const at=typeof r.lastUsedAt==='string'?Date.parse(r.lastUsedAt):r.lastUsedAt;
 const lastUsedAt=Number.isFinite(at)&&at>=0&&at<=now?at:0;
 if(r.source==='history'&&!lastUsedAt)return null;
 return {email,name:safeName(r.name),lastUsedAt,count:r.source==='history'&&Number.isSafeInteger(r.count)?Math.max(1,Math.min(r.count,10000)):0,source:r.source};
}
function match(r,q){
 if(!q)return 0;
 const e=fold(r.email),n=fold(r.name);
 if(e===q||n===q)return 4;
 if(e.startsWith(q)||n.startsWith(q))return 3;
 if(n.split(' ').some(x=>x.startsWith(q)))return 2;
 return e.includes(q)||n.includes(q)?1:-1;
}
export function recipientSuggestions({scope,rows=[],query='',exclude=[],limit=10,now=Date.now(),ranking='recent'}){
 const s=binding(scope);
 if(!Array.isArray(rows)||!Array.isArray(exclude)||!Number.isSafeInteger(limit)||limit<1||limit>30||!Number.isFinite(now)||typeof query!=='string'||query.length>254)throw Error('invalid_recipient_query');
 const excluded=new Set(exclude.map(recipientAddress).filter(Boolean).map(key)),unique=new Map();
 for(const raw of rows.slice(0,10000)){
  const r=row(raw,s,now);if(!r||excluded.has(key(r.email)))continue;
  const k=key(r.email),old=unique.get(k);
  if(!old)unique.set(k,r);
  else{
   // Avoid double-counting duplicate entries across provider history.
   unique.set(k,{email:old.email,name:r.source==='contact'&&r.name?r.name:old.name||r.name,lastUsedAt:Math.max(old.lastUsedAt,r.lastUsedAt),count:Math.max(old.count,r.count),source:old.source==='contact'||r.source==='contact'?'contact':'history'});
  }
 }
 if(!['recent','predictive'].includes(ranking))throw Error('invalid_recipient_query');
 const q=fold(query);
 // Matching remains primary. Mail opts into frequency + recency; Calendar keeps its ranking.
 const relevance=r=>r.lastUsedAt?Math.log2(1+r.count)+4/(1+Math.max(0,now-r.lastUsedAt)/604800000):0;
 return [...unique.values()].map(r=>({r,score:match(r,q)})).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||(ranking==='predictive'?relevance(b.r)-relevance(a.r):0)||b.r.lastUsedAt-a.r.lastUsedAt||b.r.count-a.r.count||a.r.email.localeCompare(b.r.email)).slice(0,limit).map(x=>Object.freeze(x.r));
}
export function participantGroups({scope,groups=[],limit=5,now=Date.now()}){
 const s=binding(scope),unique=new Map();
 if(!Array.isArray(groups)||!Number.isSafeInteger(limit)||limit<1||limit>20||!Number.isFinite(now))throw Error('invalid_recipient_query');
 for(const g of groups.slice(0,1000)){
  if(!allowed(g,s)||!Array.isArray(g.members)||g.members.length<2||g.members.length>50)continue;
  const members=[],seen=new Set();let invalid=false;
  for(const m of g.members){
   const email=recipientAddress(m?.email);
   if(!email){invalid=true;break}
   if(!seen.has(key(email))){seen.add(key(email));members.push(Object.freeze({email,name:safeName(m.name)}))}
  }
  const at=typeof g.lastUsedAt==='string'?Date.parse(g.lastUsedAt):g.lastUsedAt;
  if(invalid||members.length<2||!Number.isFinite(at)||at<=0||at>now)continue;
  const k=[...seen].sort().join(';'),old=unique.get(k);
  const item={members:Object.freeze(members),lastUsedAt:at,count:Number.isSafeInteger(g.count)?Math.max(1,Math.min(g.count,10000)):1};
  if(!old||at>old.lastUsedAt)unique.set(k,Object.freeze(item));
 }
 return [...unique.values()].sort((a,b)=>b.lastUsedAt-a.lastUsedAt||b.count-a.count).slice(0,limit);
}
// Explicit choice only; caller decides To/Cc/Bcc or required/optional.
// Pure: never sends, writes, or implicitly adds a suggestion.
export function addSelectedRecipients(current,selected){
 if(!Array.isArray(current)||!Array.isArray(selected)||current.length>50||selected.length>50)throw Error('invalid_mail_recipient');
 const result=[],seen=new Set();
 for(const item of [...current,...selected]){
  const email=recipientAddress(item?.email);
  if(!email)throw Error('invalid_mail_recipient');
  if(seen.has(key(email)))continue;
  seen.add(key(email));result.push(Object.freeze({email,name:safeName(item.name)}));
 }
 if(result.length>50)throw Error('invalid_mail_recipient');
 return result;
}
