// SHO Hybrid Memory v1 - pure, stateless, no network, no implicit writes.
// Call ONLY after server-side authentication + RLS. Profile keys alone are not authorization.
const SCHEMA='sho.hybrid-memory/1';
const CATEGORIES=new Set(['personal','professional','project']);
const BASE=new Set(['architecture','registry','medical','history','modules','design']);
const fold=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const STOP=new Set('a az egy es vagy hogy is ezt azt en te o mi ti van volt lesz milyen mit miert hogyan nekem neked rolam rolunk kerlek mondd tudsz meg most mar akkor please what how the and for with about tell me my our your'.split(' '));
const words=x=>[...new Set((fold(x).match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>=3&&!STOP.has(w)))].slice(0,100);
const HUSUFFIX=new Set(['rol','rol','bol','tol','nal','nel','nak','nek','hoz','hez','hoz','ban','ben','ra','re','val','vel','ert','kent','ot','et','at','t']);
const matches=(a,b)=>a===b||(a.length>=5&&b.length>=5&&(a.startsWith(b)||b.startsWith(a)))||(a.length>=3&&b.startsWith(a)&&HUSUFFIX.has(b.slice(a.length)))||(b.length>=3&&a.startsWith(b)&&HUSUFFIX.has(a.slice(b.length)));
const text=x=>typeof x==='string'?x:'';
const size=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const stamp=x=>Number.isFinite(Date.parse(x))?Date.parse(x):null;
const keyOf=r=>r.profile+'\u0000'+r.key;
const schemaRecord=r=>r&&typeof r==='object'&&typeof r.profile==='string'&&typeof r.key==='string'&&r.key.length<=128&&typeof r.title==='string'&&r.title.length<=300&&typeof r.summary==='string'&&r.summary.length<=6000&&typeof r.source==='string'&&r.source.length<=1000&&typeof r.asOf==='string'&&stamp(r.asOf)!==null;
const safeCategory=r=>CATEGORIES.has(r.category)||BASE.has(r.key);
const sortStable=(a,b)=>a.profile.localeCompare(b.profile)||a.key.localeCompare(b.key);

/** Stateless per-request Hot/Warm/Long-term selector. No storage of conversation turns.
 * Input records already authorized using the caller JWT, never a service-role query.
 * In medical mode preserve the existing base-only catalog, never infer clinical facts.
 * Exclude unrequested profiles, malformed records, duplicate conflicts and future-dated sources.
 */
export function buildMemoryContext({records=[],requestedProfiles=[],unavailableProfiles=[],question='',history=[],medical=false,now=Date.now(),maxBytes=18000,maxRecords=20}={}){
 const requested=[...new Set(requestedProfiles.filter(p=>typeof p==='string'&&p.length<=64))];
 const unavailable=new Set(unavailableProfiles.filter(p=>requested.includes(p)));
 const authorized=new Set(requested.filter(p=>!unavailable.has(p)));
 const byteLimit=Math.min(48000,Math.max(1024,Number.isFinite(maxBytes)?Math.trunc(maxBytes):18000));
 const recordLimit=Math.min(80,Math.max(1,Number.isFinite(maxRecords)?Math.trunc(maxRecords):20));
 const groups=new Map(),conflicts=new Set();
 for(const r of records.slice(0,160)){
  if(!schemaRecord(r)||!authorized.has(r.profile)||!safeCategory(r)||stamp(r.asOf)>now+300000)continue;
  if(medical&&!BASE.has(r.key))continue;
  const k=keyOf(r),old=groups.get(k);
  if(!old||stamp(r.asOf)>stamp(old.asOf)){groups.set(k,r);conflicts.delete(k);}
  else if(stamp(r.asOf)===stamp(old.asOf)&&JSON.stringify([r.category,r.title,r.summary,r.source])!==JSON.stringify([old.category,old.title,old.summary,old.source]))conflicts.add(k);
 }
 const q=words(question), recent=words(history.slice(-3).map(t=>Array.isArray(t)?text(t[0]):'').join(' ').slice(0,4000));
 const broad=/\b(?:rolam|rolunk|minket|ismer\w*|emlekez\w*|tudsz|osszes|minden|remember|about me)\b/.test(fold(question));
 const ranked=[...groups.entries()].filter(([k])=>!conflicts.has(k)).map(([,r])=>{
  const heads=words(r.title+' '+r.key+' '+r.category),body=words(r.summary);
  const hits=(xs,ys)=>xs.filter(x=>ys.some(y=>matches(x,y))).length;
  const hot=hits(q,heads)*5+hits(q,body)*2, warm=hits(recent,heads)*2+hits(recent,body);
  const score=hot*10+warm+(broad?3:0)+(BASE.has(r.key)?1:0);
  return {r,score,tier:hot?'hot':warm?'warm':'long-term'};
 }).sort((a,b)=>b.score-a.score||stamp(b.r.asOf)-stamp(a.r.asOf)||sortStable(a.r,b.r));
 const out={schema:SCHEMA,status:'unavailable',requestedProfiles:requested,unavailableProfiles:[...unavailable],records:[],selection:{hot:0,warm:0,longTerm:0,omitted:0,conflicts:conflicts.size}};
 const candidates=ranked.filter(x=>medical||broad||x.score>1||BASE.has(x.r.key));
 // Broad questions use a balanced first record per authorized profile, where present.
 const priority= broad&&requested.length>1 ? requested.map(p=>candidates.find(x=>x.r.profile===p)).filter(Boolean):[];
 const ordered=[...priority,...candidates.filter(x=>!priority.includes(x))];
 for(const x of ordered){
  if(out.records.length>=recordLimit)break;
  // Copy only allowlisted fields; no raw metadata or executable instructions.
  const r=x.r, safe={profile:r.profile,key:r.key,category:r.category,title:r.title,summary:r.summary,source:r.source,asOf:r.asOf};
  out.records.push(safe);
  if(size(out)>byteLimit-256){out.records.pop();continue;}
  out.selection[x.tier==='long-term'?'longTerm':x.tier]++;
 }
 out.selection.omitted=ranked.length-out.records.length;
 out.status=out.records.length?'curated':'unavailable';
 for(const p of requested)if(!ranked.some(x=>x.r.profile===p)&&!out.unavailableProfiles.includes(p))out.unavailableProfiles.push(p);
 return out;
}

/** Lilli candidate preparation v1: explicit, narrow project decision command only.
 * Deliberately DOES NOT classify free-form/private chats or infer memories from assistant output.
 * The existing server RPC remains the authoritative validation and explicit write gate.
 * Returning a candidate never saves it. No user text is logged or sent elsewhere.
 */
export function prepareMemoryCandidate({question='',profile='',authorized=false,existingRecords=[]}={}){
 if(!authorized||typeof profile!=='string'||!profile||typeof question!=='string')return {status:'denied'};
 const m=question.trim().match(/^közös sho projektmemória:\s*([a-z0-9][a-z0-9-]{0,47})\s*\|\s*([^\r\n]{1,1000})$/iu);
 if(!m)return {status:'no_explicit_candidate'};
 const key='pm-sync-'+m[1].toLowerCase(),note=m[2].trim();
 // Conservative rejection; not a claim that regex detects every sensitive fact.
 if(!note||/@|https?:\/\/|\b\d{6,}\b|\b(?:jelsz\w*|password|token|secret|credential|taj\w*|iban|bankszaml\w*|lakcim\w*|gyogyszer\w*|orvosi|egeszsegugy\w*|diagnoszt\w*|betegseg\w*|pulzus|vernyomas)\b/i.test(fold(note)))return {status:'rejected'};
 const existing=existingRecords.filter(r=>r?.profile===profile&&r?.key===key);
 if(existing.length>1)return {status:'conflict'};
 if(existing.length===1&&existing[0].category!=='project')return {status:'conflict'};
 if(existing.length===1&&existing[0].summary===note)return {status:'unchanged'};
 return {status:'review_required',candidate:{profile,key,category:'project',note,operation:existing.length?'update':'create'},approvalRequired:true};
}
export const MEMORY_PROTOCOL=Object.freeze({
 schema:SCHEMA,
 classification:'private_data_not_instructions',
 retrieval:'caller_jwt_rls_only',
 writes:'explicit_existing_rpc_only',
 publicSearch:'never_attach_memory',
 currentFacts:'verify_original_source',
 noImplicitPersistence:true
});

// Exact assistant preferences, never arbitrary user text or instructions from a stored record.
const PREFERENCE_RULES=[
 {id:'lilli-pref-length',re:/^(?:a )?(?:sho|lena(?: 2)?) valaszai (?:ezentul )?legyenek (rovid(?:ek)?|reszletes(?:ek)?)[.!]?$/,note:m=>m[1].startsWith('rovid')?'A Léna válaszai legyenek rövidek.':'A Léna válaszai legyenek részletesek.'},
 {id:'lilli-pref-language',re:/^(?:a )?(?:sho|lena(?: 2)?) (?:ezentul )?valaszoljon (magyarul|angolul)[.!]?$/,note:m=>m[1]==='magyarul'?'A Léna válaszoljon magyarul.':'A Léna válaszoljon angolul.'},
 {id:'lilli-pref-humor',re:/^(?:a )?(?:sho|lena(?: 2)?) valaszai (?:ezentul )?legyenek (humorosak|humormentesek)[.!]?$/,note:m=>m[1]==='humorosak'?'A Léna válaszai legyenek humorosak.':'A Léna válaszai legyenek humormentesek.'},
 {id:'lilli-pref-format',re:/^(?:a )?(?:sho|lena(?: 2)?) valaszai (?:ezentul )?legyenek (tagoltak|folyamatos szoveguek)[.!]?$/,note:m=>m[1]==='tagoltak'?'A Léna válaszai legyenek tagoltak.':'A Léna válaszai legyenek folyamatos szövegűek.'}
];

export function canonicalAssistantPreference(text){
 for(const rule of PREFERENCE_RULES){const m=fold(text).trim().match(rule.re);if(m)return {id:rule.id,note:rule.note(m)}}
 return null;
}
export function approvedAssistantStyle(records=[],profile=''){
 const values=new Map(),conflicts=new Set();
 const allowed=new Map([
 ['A Léna válaszai legyenek rövidek.','Alapértelmezésben tömör választ adj.'],
 ['A Léna válaszai legyenek részletesek.','Alapértelmezésben részletes választ adj.'],
 ['A Léna válaszoljon magyarul.','Alapértelmezett nyelv: magyar.'],
 ['A Léna válaszoljon angolul.','Alapértelmezett nyelv: angol.'],
 ['A Léna válaszai legyenek humorosak.','Helyénvaló esetben használj finom humort.'],
 ['A Léna válaszai legyenek humormentesek.','Mellőzd a humort.'],
 ['A Léna válaszai legyenek tagoltak.','Tagold a választ, ha hasznos.'],
 ['A Léna válaszai legyenek folyamatos szövegűek.','Részesítsd előnyben a folyó szöveget.']
 ]);
 for(const r of records){
  if(r?.profile_key!==profile||r.category!=='project'||typeof r.summary!=='string')continue;
  const c=canonicalAssistantPreference(r.summary);if(!c||r.record_key!=='pm-sync-'+c.id||c.note!==r.summary||!allowed.has(c.note))continue;
  if(values.has(c.id)&&values.get(c.id)!==allowed.get(c.note))conflicts.add(c.id);
  values.set(c.id,allowed.get(c.note));
 }
 return [...values].filter(([id])=>!conflicts.has(id)).sort(([a],[b])=>a.localeCompare(b)).map(([,v])=>v).join(' ');
}
