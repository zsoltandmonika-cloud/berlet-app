// Smart Evidence v1. Ranking and research targeting only; never certifies a source or relaxes the review gate.
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const tokens=s=>[...new Set(fold(s).match(/[\p{L}\d]{3,}/gu)||[])];
const stop=new Set('the and for with from that this what how which about into are was were has have not all egy azzal hogy milyen hogyan melyik mely ezek azok illetve vagy szerint alapjan kapcsolatban kerdes vizsgald hatas hatasai alkalmazas'.split(' '));
const terms=s=>tokens(s).filter(w=>!stop.has(w)).slice(0,40);
const host=u=>String(u||'').match(/^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i)?.[1]?.toLowerCase().replace(/^www\./,'')||'';
const matches=(h,d)=>!!h&&(h===d||h.endsWith('.'+d));
const norm=s=>fold(s).replace(/\s+/g,' ').trim();
const clean=s=>String(s||'').replace(/[\uE000-\uF8FF]cite[\uE000-\uF8FF][\w\uE000-\uF8FF]+[\uE000-\uF8FF]/gu,'').replace(/\[wordlim:\s*\d+\]/gi,'').replace(/^\s*(?:(?:published|crawled):\s*(?:today|yesterday|\d+(?:\.\d+)?\s+(?:day|week|month|year|hour|minute)s?\s+ago)\s*[;,.]?\s*)+/i,'').trim();
export function rankEvidence(rows,focus,{query='',target=null,retain=[]}={}){
 const domains=(focus?.sources||[]).map(x=>String(x.domain||'').toLowerCase().replace(/^www\./,'')).filter(x=>/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(x));
 if(!Array.isArray(rows)||!domains.length)return rows||[];
 const targetDomains=(target?.domains||[]).filter(d=>domains.includes(d)),wanted=terms(query),gap=terms(target?.terms||''),kept=new Set(retain);
 const seen=new Set(),records=[];
 for(const row of rows){
  const h=host(row?.url);
  if(!h||seen.has(row.url)||typeof row.snippet!=='string')continue;
  const snippet=clean(row.snippet);
  if(snippet.length<30)continue;
  seen.add(row.url);
  const title=norm(row.title),body=norm(snippet),url=norm(row.url);
  const primary=domains.findIndex(d=>matches(h,d));
  const targetRank=targetDomains.findIndex(d=>matches(h,d));
  // Ranking signals, not proof of authority. No language variants or distinct URLs are merged.
  const rel=wanted.reduce((n,w)=>n+(title.includes(w)||url.includes(w)?3:body.includes(w)?1:0),0);
  const gapRel=gap.reduce((n,w)=>n+(title.includes(w)||url.includes(w)?2:body.includes(w)?1:0),0);
  const score=(primary>=0?40+Math.max(0,8-primary):0)+(targetRank>=0?18-targetRank:0)+Math.min(24,rel)+Math.min(18,gapRel)+(kept.has(row.url)?10:0);
  records.push({row:{...row,snippet},h,primary,score,rel});
 }
 const out=[],counts=new Map(),remaining=records.sort((a,b)=>b.score-a.score);
 // Reserve the first slot per recommended host, then rank with a diversity penalty.
 // Reserve four alternative-source positions in the first 24, if alternatives exist.
 const first=remaining.filter(r=>r.primary>=0);
 for(const d of domains){const r=first.find(x=>matches(x.h,d)&&!out.includes(x));if(r&&out.length<8){out.push(r);counts.set(r.h,(counts.get(r.h)||0)+1)}}
 const pool=remaining.filter(r=>!out.includes(r));
 const alternateQuota=Math.min(4,pool.filter(r=>r.primary<0).length);
 while(pool.length){
  const alternateCount=out.filter(r=>r.primary<0).length;
  const needAlternative=out.length<24&&24-out.length<=alternateQuota-alternateCount;
  let idx=-1,best=-Infinity;
  for(let i=0;i<pool.length;i++){const r=pool[i];if(needAlternative&&r.primary>=0)continue;
   const score=r.score-12*(counts.get(r.h)||0);
   if(score>best){best=score;idx=i}
  }
  if(idx<0)idx=0;
  const r=pool.splice(idx,1)[0];out.push(r);counts.set(r.h,(counts.get(r.h)||0)+1);
 }
 return out.map(x=>x.row);
}
export function retainedEvidence(normalized,ledger){
 if(!normalized?.valid)return [];
 const authority=new Set((normalized.review?.evidence||[]).filter(e=>e.authority&&e.verified&&e.retrieved).map(e=>e.id));
 const used=new Set((normalized.review?.claims||[]).filter(c=>c.status==='supported').flatMap(c=>c.refs||[]));
 return (ledger||[]).filter(e=>authority.has(e.id)&&used.has(e.id)).map(e=>e.url).slice(0,12);
}
export function chooseGap(route,focus,normalized,reason,round,attempts,gapTarget){
 const original=gapTarget(route,focus,normalized,reason,round);
 const missing=original.missing||[];
 if(reason==='contradictory_evidence'||!missing.length)return original;
 const candidates=missing.map(k=>gapTarget(route,{...focus,checks:[k]},normalized,reason,round)).filter(x=>x.key!=='evidence_gap');
 if(!candidates.length)return original;
 const least=Math.min(...candidates.map(x=>attempts.get(x.key)||0));
 const chosen=(attempts.get(original.key)||0)===least?original:candidates.find(x=>(attempts.get(x.key)||0)===least)||original;
 return {...chosen,missing,instruction:chosen.instruction+' A kiegészítő kutatásban kizárólag ezt a bizonyítékhiányt oldd fel. A döntő eredeti dokumentum releváns rendelkezését vagy bekezdését és az alkalmazhatóságot ténylegesen alátámasztó szövegrészletet keresd. Ne ismételd a már igazolt hátteret. Ha a hiány nem oldható fel, jelöld, ne gyárts bizonyítékot.'};
}
export function evidenceFingerprint(rows){
 return (rows||[]).map(r=>String(r.url)+'\n'+norm(r.snippet)).sort().join('\n');
}
export function stopWithoutNewEvidence(previous,current,previousFingerprint,currentFingerprint,targeted,rounds,gate){
 return !!(targeted&&rounds>=2&&previous?.valid&&current?.valid&&gate?.next_decision?.action==='continue'&&previous.gap===current.gap&&current.passed<=previous.passed&&current.supported<=previous.supported&&!current.official.some(x=>!previous.official.includes(x))&&previousFingerprint===currentFingerprint);
}
// Display-only duplicate filtering. Never merge claims, citations or evidence.
// Different numbers, negation, or modality are always preserved.
export function distinctEditorial(lines){
 const seen=[];
 const facts=[];
 for(const raw of lines||[]){
  const text=String(raw),n=norm(text),words=terms(n),numbers=(n.match(/\d+(?:[.,/-]\d+)*/g)||[]).sort().join('|');
  const polarity=(n.match(/\b(?:nem|nincs|nelkul|kotelezo|lehet|valaszthat\w*|tilos|kivetel\w*|mentes\w*|enged\w*)\b/g)||[]).sort().join('|');
  const set=new Set(words);
  const duplicate=seen.some(x=>{
   if(x.n===n)return true;
   if(numbers!==x.numbers||polarity!==x.polarity||set.size<6||x.set.size<6)return false;
   const shared=[...set].filter(w=>x.set.has(w)).length;
   return shared/(set.size+x.set.size-shared)>=0.82;
  });
  if(!duplicate){seen.push({n,set,numbers,polarity});facts.push(text)}
 }
 return facts;
}
