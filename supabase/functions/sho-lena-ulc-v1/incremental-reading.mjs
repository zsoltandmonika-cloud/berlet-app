import {distinctEditorial} from './smart-evidence.mjs';
// Progressive editorial view. Never changes the authoritative research gate.
export const PREVIEW_INSTRUCTION=" Az előnézet első 1–2 állítása lehetőleg stabil, nem dátumfüggő szakmai tény legyen. A jogi hatályt, alkalmazási dátumot vagy más aktuális státuszt csak akkor említsd, ha azt az adott állításnál közvetlenül alátámasztja a ténylegesen lekért hivatalos dokumentum. A tényjegyzék elején adj legfeljebb három, külön sorba írt magyar szakmai mondatot ebben a formában: ELŐNÉZET: teljes mondat. | FORRÁS: https://a-ténylegesen-lekért-dokumentum-pontos-url-je (az URL után ne tegyél pontot) A konkrét URL-t a tényleges találatból vedd át; ez a technikai forráskapcsolat nem lesz látható az előnézetben. Használd a valódi URL-annotációt is, ha elérhető. Csak közvetlenül alátámasztott tényt válassz, ne találj ki forrást. Ne másolj nyers találati kivonatot vagy belső jelölést. A többi részben a szokásos részletes tényjegyzéket add meg. Ezek előzetes kutatási eredmények, nem teljes körűen ellenőrzött következtetések.";
const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const noise=/\bturn\d+(?:search|view|fetch|news)\d+\b|wordlim|crawled:|published:|https?:\/\/|[\uE000-\uF8FF]|<[^>]*>|\[\[|\[F\d+\]|\b(?:system|assistant|developer)\s*:|(?:ignore|disregard|override).{0,30}(?:instruction|prompt)/i;
const temporal=/\d{4}|\b\d{1,2}[./-]\d{1,2}\b|hatály|határidő|kezdőnap|közzététel|kihirdet|jelenleg|aktuális|érvényes|alkalmazandó|kötelező|mentesség|jogosult|tilos|adómérték|dózis|adagolás|kezelés|terápia|kamat|árfolyam|százalék|%/iu;
const key=s=>clean(s).normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}]/gu,'').replace(/\s+/g,' ');
export function createIncrementalReading({domains=[],isPrivate=()=>false,publicURL=x=>x,opening=''}={}){
 const allowed=domains.map(x=>String(x).toLowerCase()).filter(x=>/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(x));
 const seen=new Set(),blocked=new Set();let preliminary=new Map(),claims=[],caveat=false,last='';
 const good=s=>s.length>=30&&s.length<=330&&!noise.test(s)&&!isPrivate(s)&&/[.!?]$/.test(s)&&/\p{L}/u.test(s);
 const base=clean(opening).slice(0,800),end=Math.max(base.lastIndexOf('. '),base.lastIndexOf('? '),base.lastIndexOf('! '),/[.!?]$/.test(base)?base.length-1:-1);
 let intro=end>=30?base.slice(0,end+1):'';
 if(noise.test(intro)||isPrivate(intro))intro='';
 let diagnostics={lines:0,rejectedText:0,rejectedSource:0,accepted:0};
 function addResearch(output,sources,limit=3){
  diagnostics={lines:0,rejectedText:0,rejectedSource:0,accepted:0};
  if(!Array.isArray(output)||!Array.isArray(sources))return 0;
  const byURL=new Map(sources.map(x=>[x.url,x.id]));
  const retrieved=new Set();
  for(const item of output)if(item?.type==='web_search_call')for(const row of item.results||[])if(row?.type==='text_result'&&typeof row.snippet==='string'&&row.snippet.trim().length>=30){
   const u=publicURL(row.url);if(u)retrieved.add(u);
  }
  const eligible=u=>{const host=typeof u==='string'?u.match(/^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i)?.[1]?.toLowerCase():null;return host&&allowed.some(d=>host===d||host.endsWith('.'+d))&&retrieved.has(u)&&Number.isSafeInteger(byURL.get(u))&&byURL.get(u)>0};
  let added=0;
  for(const item of output){
   if(item?.type!=='message')continue;
   for(const p of item.content||[]){
    if(p?.type!=='output_text'||typeof p.text!=='string')continue;
    const marks=(p.annotations||[]).filter(a=>a?.type==='url_citation'&&Number.isInteger(a.end_index)&&a.end_index>=0&&a.end_index<=p.text.length);
    for(const m of p.text.matchAll(/^[ \t]*(?:[-*]\s+|\d+[.)]\s+)?(?:\*\*)?ELŐNÉZET\s*:(?:\*\*)?[ \t]+([^\r\n]+)$/gimu)){
     if(added>=limit||preliminary.size>=6)return added;
     diagnostics.lines++;
     let value=m[1],explicit=null;
     const link=value.match(/\s*\|\s*(?:\*\*)?FORRÁS\s*:(?:\*\*)?\s*(https:\/\/[^\s<>|]+)\s*$/iu);
     if(link){explicit=publicURL(link[1]);value=value.slice(0,link.index)}
     // Only well-formed trailing citation marks are stripped, never search metadata.
     const fact=clean(value.replace(/\s*[\uE000-\uF8FF]cite[\uE000-\uF8FF][\w\uE000-\uF8FF]+[\uE000-\uF8FF]\s*$/u,'').replace(/\*\*/g,''));
     if(!good(fact)){diagnostics.rejectedText++;continue}
     const k=key(fact);if(seen.has(k)||blocked.has(k))continue;
     const start=m.index,end=m.index+m[0].length;
     const refs=marks.filter(a=>a.end_index>start&&a.end_index<=end+1&&(!Number.isInteger(a.start_index)||a.start_index>=start)).map(a=>publicURL(a.url));
     if(explicit)refs.push(explicit);
     if(!refs.some(eligible)){diagnostics.rejectedSource++;continue}
     seen.add(k);preliminary.set(k,fact);added++;diagnostics.accepted++;
    }
   }
  }
  return added;
 }
 function review(n,sources,reviewedReading){
  claims=[];caveat=false;
  if(!n?.valid)return 0;
  if(n.review.unresolved_conflict||n.review.claims.some(c=>c.status==='contradicted')){
   for(const k of preliminary.keys())blocked.add(k);preliminary.clear();return 0;
  }
  // Current-date uncertainty must not hide independent, supported background claims.
  // Keep the entire final review unchanged; only the editorial preview uses a narrower filter.
  const sourceIds=new Set(sources.map(s=>s.id));
  const evidence=new Map(n.review.evidence.map(e=>[e.id,e]));
  for(let i=0;i<n.review.claims.length&&claims.length<4;i++){
   const c=n.review.claims[i],s=n.summary[i];
   if(c.status!=='supported'||!s||!c.refs.some(id=>evidence.get(id)?.authority&&evidence.get(id)?.retrieved&&evidence.get(id)?.verified))continue;
   if(!s.refs.some(id=>sourceIds.has(id)))continue;
   let fact=clean(s.claim).replace(/\*\*/g,'');
   if(!/[.!?]$/.test(fact))fact+='.';
   if(!good(fact)||(!n.currency&&temporal.test(fact)))continue;
   const k=key(fact);if(claims.some(x=>key(x)===k)||blocked.has(k))continue;
   claims.push(fact);preliminary.delete(k);
  }
  caveat=!n.currency;
  if(claims.length){preliminary.clear();intro=''}
  return claims.length;
 }
 function snapshot(status){
  const parts=['Lilli első forráskutatása: '+clean(status).slice(0,200)];
  const displayed=distinctEditorial([...claims,...preliminary.values()]),reviewed=distinctEditorial(claims),pending=displayed.slice(reviewed.length);
  if(reviewed.length)parts.push(caveat?'Előzetesen alátámasztott részállítások, az aktuális hatály és dátumok ellenőrzése még nem teljes:':'Előzetesen alátámasztott megállapítások, a teljes ellenőrzés még folyamatban van:',...reviewed);
  if(pending.length)parts.push('Első szakmai megállapítások · előzetes kutatási eredmény:',...pending);
  if(!claims.length&&!preliminary.size&&intro)parts.push('Előzetes háttérmagyarázat · nem friss forrásellenőrzés:',intro);
  const text=parts.join('\n\n');if(text===last)return '';last=text;return text;
 }
 return {addResearch,review,diagnostics:()=>({...diagnostics}),clearReview:()=>{claims=[];for(const k of preliminary.keys())blocked.add(k);preliminary.clear()},snapshot};
}
export function tuneFollowupReview(candidates,{mode,rounds,previous,plan}){
 if(mode!=='auto'||rounds<2||!plan?.enabled||!previous?.valid||previous.review?.unresolved_conflict||previous.review?.claims?.some(c=>c.status==='contradicted'))return candidates;
 // Missing evidence needs focused verification, not a second high-effort pass.
 return candidates.filter(c=>c.effort!=='high').map(c=>({...c,timeoutMs:Math.min(c.timeoutMs,40000),reason:'focused_followup_'+c.reason}));
}
export function tuneSynthesis(candidates,{mode,plan,adaptive}){
 if(mode!=='auto'||!plan?.enabled||adaptive?.gate==='review_gate_met'||adaptive?.reviewConflict!==false||!['authority_missing','currency_missing','independence_missing','claims_missing','evidence_gap','deadline_reached','targeted_no_material_progress'].includes(adaptive?.reason))return candidates;
 const high=candidates.find(c=>c.reason==='expert_high_synthesis'),medium=candidates.find(c=>c.reason==='professional_synthesis');
 if(!high||!medium)return candidates;
 // Same output headroom; more reasoning cannot recover missing primary evidence.
 return [{...medium,maxOutput:high.maxOutput,minOutput:high.minOutput,reason:'evidence_limited_professional_synthesis'},...candidates.filter(c=>c!==high&&c!==medium)];
}
