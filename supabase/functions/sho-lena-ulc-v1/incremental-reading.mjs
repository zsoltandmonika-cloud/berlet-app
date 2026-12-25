// Read-only preview: source excerpts are not reviewed claims. The final gate is untouched.
const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const excerpt=s=>{
 const words=clean(s).split(' ');if(words.length<5)return '';
 let result=words.slice(0,20).join(' ');
 if(result.length>240)result=result.slice(0,240).replace(/\s+\S*$/,'');
 return result+(words.length>20||result.length<clean(s).length?'…':'');
};
export function createIncrementalReading({domains=[],isPrivate=()=>false}={}){
 const allowed=domains.map(x=>String(x).toLowerCase()).filter(x=>/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(x));
 const snippets=new Map();let claims=[],status='',last='';
 function add(rows,sources,limit=2){
  if(!Array.isArray(rows)||!Array.isArray(sources))return 0;
  const byURL=new Map(sources.map(x=>[x.url,x.id]));let added=0;
  for(const row of rows){
   if(added>=limit||snippets.size>=6)break;
   // URLs are already canonicalized by nativeResult/evidenceRows. Reject userinfo, ports and off-domain hosts again.
   const host=typeof row.url==='string'?row.url.match(/^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i)?.[1]?.toLowerCase():null;
   if(!host||!allowed.some(d=>host===d||host.endsWith('.'+d)))continue;
   if(!Number.isSafeInteger(byURL.get(row.url))||byURL.get(row.url)<1)continue;
   const sourceText=clean(row.snippet);
   // No personal content, URLs, source-internal markup or instruction-like text in the live pane.
   if(!sourceText||isPrivate(sourceText)||/https?:\/\/|<[^>]*>|(?:ignore|disregard|override).{0,30}(?:instruction|prompt)|(?:system|assistant|developer)\s*:/i.test(sourceText))continue;
   const quote=excerpt(sourceText);if(!quote)continue;
   const key=row.url+'\n'+quote;if(snippets.has(key))continue;
   // At most one short excerpt per source document.
   if([...snippets.values()].some(x=>x.url===row.url))continue;
   const title=clean(row.title).slice(0,110);
   if(isPrivate(title))continue;
   snippets.set(key,{url:row.url,text:'Forrás '+byURL.get(row.url)+' · ' +host+(title?' · '+title:'')+': „'+quote+'”'});
   added++;
  }
  return added;
 }
 function review(n,sources,reviewedReading){
  claims=[];
  if(!n?.valid||!n.currency||n.review.unresolved_conflict||n.review.claims.some(c=>c.status==='contradicted'))return 0;
  // Partial preview requires actual reviewer-designated authority for EACH claim.
  const strict={...n,review:{...n.review,claims:n.review.claims.map(c=>({...c,requires_authority:true}))}};
  const reading=reviewedReading(strict,sources);
  if(!reading)return 0;
  claims=reading.split(/\n\s*\n/).slice(1,4).filter(x=>!isPrivate(x));
  return claims.length;
 }
 function snapshot(next){
  status=clean(next).slice(0,220);
  const parts=['Lilli első forráskutatása: '+status];
  if(snippets.size)parts.push('Eredeti nyelvű keresési forrásrészletek (még nem teljes körűen ellenőrzött állítások):',...[...snippets.values()].map(x=>x.text));
  if(claims.length)parts.push('Előzetesen alátámasztott megállapítások, csak az eddig ellenőrzött részállítások; a teljes válasz még változhat:',...claims);
  // Existing browser intro renderer accepts up to 12 paragraphs. Keep all reviewed claims.
  const text=parts.length<=12?parts.join('\n\n'):[...parts.slice(0,8),...parts.slice(-4)].join('\n\n');
  if(text===last)return '';last=text;return text;
 }
 return {add,review,clearReview:()=>{claims=[]},snapshot};
}
