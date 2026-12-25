// Editorial preview, never a raw search result. Final validation remains independent.
export const PREVIEW_INSTRUCTION=" A válaszod első legfeljebb három külön sora legyen ELŐNÉZET: kezdetű, egyenként egy teljes, természetes magyar szakmai mondat, konkrét adattal vagy következménnyel. Mindegyikhez használd a webkereső valódi URL-hivatkozási annotációját az adott mondat végén. Csak közvetlenül alátámasztott tényt válassz; ha nincs ilyen, hagyd ki a sort. Ne másolj találati kivonatot, angol forrásszöveget, belső cite jelölést, forráscímet vagy metaadatot. A többi részben a szokásos részletes tényjegyzéket add meg. Az ELŐNÉZET sorok kutatási részeredmények, nem teljes körűen ellenőrzött következtetések.";
const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const noise=/\bturn\d+(?:search|view|fetch|news)\d+\b|wordlim|crawled:|published:|https?:\/\/|[]|<[^>]*>|\[\[|\[F\d+\]|\b(?:system|assistant|developer)\s*:|(?:ignore|disregard|override).{0,30}(?:instruction|prompt)/i;
const key=s=>clean(s).normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}]/gu,'').replace(/\s+/g,' ');
export function createIncrementalReading({domains=[],isPrivate=()=>false,publicURL=x=>x}={}){
 const allowed=domains.map(x=>String(x).toLowerCase()).filter(x=>/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(x));
 const seen=new Set();let preliminary=new Map(),claims=[],last='';
 const accept=s=>s.length>=35&&s.length<=330&&!noise.test(s)&&!isPrivate(s)&&/[.!?]$/.test(s)&&/\p{L}/u.test(s);
 function addResearch(output,sources,limit=3){
  if(!Array.isArray(output)||!Array.isArray(sources))return 0;
  const byURL=new Map(sources.map(x=>[x.url,x.id]));let added=0;
  for(const item of output){
   if(item?.type!=='message')continue;
   for(const p of item.content||[]){
    if(p?.type!=='output_text'||typeof p.text!=='string')continue;
    const marks=(p.annotations||[]).filter(a=>a?.type==='url_citation'&&Number.isInteger(a.end_index)&&a.end_index>=0&&a.end_index<=p.text.length);
    for(const m of p.text.matchAll(/^ELŐNÉZET:[ \t]+([^\r\n]+)$/gmu)){
     if(added>=limit||preliminary.size>=6)return added;
     const fact=clean(m[1]);
     if(!accept(fact)||seen.has(key(fact)))continue;
     // Citation must actually belong to this sentence and point to a recognized source.
     const start=m.index+'ELŐNÉZET:'.length,end=m.index+m[0].length;
     const refs=marks.filter(a=>a.end_index>start&&a.end_index<=end&&(!Number.isInteger(a.start_index)||a.start_index>=start)).map(a=>publicURL(a.url)).filter(u=>{
      const host=typeof u==='string'?u.match(/^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i)?.[1]?.toLowerCase():null;
      return host&&allowed.some(d=>host===d||host.endsWith('.'+d))&&Number.isSafeInteger(byURL.get(u))&&byURL.get(u)>0;
     });
     if(!refs.length)continue;
     seen.add(key(fact));preliminary.set(key(fact),fact);added++;
    }
   }
  }
  return added;
 }
 function review(n,sources,reviewedReading){
  claims=[];
  if(!n?.valid)return 0;
  if(n.review.unresolved_conflict||n.review.claims.some(c=>c.status==='contradicted')){preliminary.clear();return 0}
  if(!n.currency)return 0;
  const strict={...n,review:{...n.review,claims:n.review.claims.map(c=>({...c,requires_authority:true}))}};
  const reading=reviewedReading(strict,sources);
  if(!reading)return 0;
  claims=reading.split(/\n\s*\n/).slice(1,4).map(s=>clean(s).replace(/\s*\(Forrás \d+(?:,\s*\d+)*\)\s*$/,'')).filter(s=>s.length>=20&&s.length<=300&&!noise.test(s)&&!isPrivate(s));
  // Once a genuinely supported claim is available, prefer it over tentative research.
  if(claims.length)preliminary.clear();
  return claims.length;
 }
 function snapshot(status){
  const parts=['Lilli első forráskutatása: '+clean(status).slice(0,200)];
  if(claims.length)parts.push('Előzetesen alátámasztott megállapítások, a teljes ellenőrzés még folyamatban van:',...claims);
  if(preliminary.size)parts.push('Első szakmai megállapítások · előzetes kutatási eredmény:',...[...preliminary.values()]);
  const text=parts.join('\n\n');if(text===last)return '';last=text;return text;
 }
 return {addResearch,review,clearReview:()=>{claims=[];preliminary.clear()},snapshot};
}
