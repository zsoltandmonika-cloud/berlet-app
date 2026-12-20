// Golden Standard v0.25: display-only transformations. Keep the cited answer intact.
export function editorialSections(sections,nativeCitations=[]){
 // Native citation transport markers are not user-facing prose.
 // Preserve code spans/fences and ordinary text, and handle an unfinished marker during SSE.
 const stripNative=v=>String(v??'')
  .replace(/\uE200cite(?:\uE202turn\d+(?:search|view|news|fetch|image|file|product|business|reddit|youtube)\d+)+\uE201/gi,'')
  .replace(/\uE200(?:c(?:i(?:t(?:e(?:\uE202(?:turn[a-z0-9]*)?)*)?)?)?)?$/i,'');
 const stripNativeBody=v=>{
  let fence='';
  return String(v??'').split('\n').map(line=>{
   const f=/^\s*(\x60{3,}|~{3,})/.exec(line);
   if(f){if(!fence)fence=f[1][0];else if(fence===f[1][0])fence='';return line}
   if(fence)return line;
   return line.split(/(\x60[^\x60]*\x60)/g).map((part,i)=>i%2?part:stripNative(part)).join('');
  }).join('\n');
 };
 const index=new Map(),conflicts=new Set();
 const safeUrl=v=>{try{const u=new URL(v);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u:null}catch{return null}};
 for(const section of sections.filter(s=>s.isSource)){
  for(const m of section.body.matchAll(/\[(?:F|Forrás\s+)(\d{1,4})(?::[^\]\r\n]*)?\]\((https?:\/\/[^\s)]+)\)/giu)){
   if(!safeUrl(m[2]))continue;
   if(index.has(m[1])&&index.get(m[1])!==m[2])conflicts.add(m[1]);else index.set(m[1],m[2]);
  }
 }
 const result=sections.map(section=>{
  const displayTitle=stripNative(section.title);
  if(section.isSource)return {...section,displayTitle,displayBody:stripNativeBody(section.body),references:[]};
  const moved=new Map();
  const add=raw=>{const u=safeUrl(raw);if(!u)return false;moved.set(u.href,{url:u.href,label:u.hostname.replace(/^www\./i,'')});return true};
  const hostLabel=(label,raw)=>{
   const u=safeUrl(raw);if(!u)return false;
   const name=s=>s.trim().replace(/^https?:\/\//i,'').replace(/^www\./i,'').replace(/\/$/,'').toLowerCase();
   return name(label)===name(u.hostname)||label===raw||/^(?:F\d+|Forrás(?:\s+\d+)?|Source(?:\s+\d+)?)$/i.test(label.trim());
  };
  let fence='';
  const body=section.body.split('\n').map(line=>{
   const f=/^\s*(\x60{3,}|~{3,})/.exec(line);
   if(f){if(!fence)fence=f[1][0];else if(fence===f[1][0])fence='';return line}
   if(fence)return line;
   return line.split(/(\x60[^\x60]*\x60)/g).map((part,i)=>{
    if(i%2)return part;
    let clean=stripNative(part).replace(/[ \t]*\((?:Forrás:\s*)?(\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\))\)/giu,(all,link,label,url)=>hostLabel(label,url)&&add(url)?'':all);
    clean=clean.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,(all,label,url)=>hostLabel(label,url)&&add(url)?'':all);
    clean=clean.replace(/[ \t]*\[F(\d{1,4})\](?!\s*\()/giu,(all,n)=>!conflicts.has(n)&&index.has(n)&&add(index.get(n))?'':all);
    clean=clean.replace(/[ \t]*\(((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+)\)/gi,(all,host)=>{
     const choices=[...new Set((section.links||[]).filter(v=>{const u=safeUrl(v);return u&&u.hostname.replace(/^www\./i,'').toLowerCase()===host.replace(/^www\./i,'').toLowerCase()}))];
     return choices.length===1&&add(choices[0])?'':all;
    });
    return clean.replace(/[ \t]+([.,;!?])/g,'$1').replace(/[ \t]+$/,'');
   }).join('');
  }).join('\n');
  return {...section,displayTitle,displayBody:body,references:[...moved.values()]};
 });
 // Actual API annotations without a resolvable section stay in a global references section.
 // Never infer a section from a turn ID or substitute a guessed URL.
 const canonical=v=>{const u=safeUrl(v);if(!u)return '';u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||/^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);u.pathname=u.pathname.replace(/\/+$/,'')||'/';return u.href;};
 const represented=new Set(result.flatMap(s=>[...Array.from(String(s.displayBody||'').matchAll(/\]\((https?:\/\/[^\s)]+)\)/g),m=>canonical(m[1])),...s.references.map(r=>canonical(r.url))]).filter(Boolean));
 const extra=[];
 for(const row of nativeCitations){const u=safeUrl(row?.url);const key=canonical(row?.url);if(!u||!key||represented.has(key))continue;represented.add(key);extra.push({url:u.href,label:String(row.title||u.hostname.replace(/^www\./i,'')).slice(0,200)});}
 if(extra.length){let appendix=result.findLast(x=>x.isSource);if(!appendix){let id='native-verified-sources';while(result.some(x=>x.id===id))id+='-x';appendix={id,title:'Források',displayTitle:'Források',body:'',displayBody:'',markdown:'',subjects:[],imageSources:[],links:[],isSource:true,references:[]};result.push(appendix)}appendix.references.push(...extra);}
 return result;
}
export const premiumCss="\n/* GS Search Presentation v0.25 - local native sections only */\n#latest:has(.native-flow-root){padding-inline:clamp(10px,2.7vw,22px)}\n#latest .native-flow-root{--editorial-inset:clamp(12px,3.5vw,24px);display:grid;gap:14px;min-width:0;max-width:860px;margin-inline:auto;color:var(--reply-ink);font-size:clamp(14px,3.7vw,16px);line-height:1.62}\n#latest .native-flow-root section.reply-section{margin:0;padding:var(--editorial-inset);border:1px solid color-mix(in srgb,var(--reply-line) 58%,transparent);border-radius:16px;background:var(--reply-surface);box-shadow:0 3px 14px #20131e08;overflow-wrap:anywhere;min-width:0}\n#latest .native-flow-root section.reply-section:first-child{background:linear-gradient(150deg,var(--reply-surface),color-mix(in srgb,var(--reply-surface) 86%,var(--reply-line)));border-color:var(--reply-line)}\n#latest .native-flow-root section.reply-section>.section-title{font-size:clamp(19px,5vw,27px);font-weight:750;line-height:1.2;letter-spacing:-.025em;border:0;padding:0;margin:0 0 12px;color:var(--reply-accent);text-wrap:balance}\n#latest .native-flow-root .native-rank{display:inline-block;font-size:.73em;font-weight:800;letter-spacing:-.015em;margin-right:.45em;color:var(--reply-accent);font-variant-numeric:tabular-nums}\n#latest .native-flow-root .section-content{padding:0;min-width:0}\n#latest .native-flow-root .native-flow-body>p{margin:0 0 .92em;padding:0;background:none;color:inherit;font:inherit}\n#latest .native-flow-root .native-flow-body>p:first-child{font-size:1.045em;line-height:1.65}\n#latest .native-flow-root :is(h4,h5){font-size:1.02em;line-height:1.3;margin:17px 0 8px;font-weight:720;color:var(--reply-accent)}\n#latest .native-flow-root :is(ul,ol){padding-inline-start:1.35em;margin:8px 0 14px}\n#latest .native-flow-root li{margin:5px 0}\n#latest .native-flow-root strong{display:inline;color:var(--reply-accent);font-weight:690}\n#latest .native-flow-root a{display:inline;min-height:0;padding:0;border:0;border-radius:0;background:none;color:var(--reply-accent);font:inherit;text-decoration:underline;text-underline-offset:3px;white-space:normal;overflow-wrap:anywhere}\n#latest .native-flow-root .native-flow-pictures{margin:10px calc(-1 * var(--editorial-inset)) 16px;display:grid;gap:8px}\n#latest .native-flow-root .native-flow-pictures:empty,#latest .native-flow-root .native-flow-refs:empty{display:none}\n#latest .native-flow-root .reply-photo{border:0;border-radius:0;overflow:hidden;margin:0;background:transparent;min-width:0}\n#latest .native-flow-root .reply-photo img{width:100%;height:auto;max-height:46dvh;object-fit:contain;display:block;background:transparent}\n#latest .native-flow-root .reply-photo figcaption{padding:5px var(--editorial-inset);font-size:11px;line-height:1.4;color:var(--reply-accent)}\n#latest .native-flow-root .reply-photo figcaption strong{display:block;font-size:12px;font-weight:550;margin:0 0 2px}\n#latest .native-flow-root .reply-photo figcaption a{font-size:11px}\n#latest .native-flow-root .native-flow-refs{display:flex;flex-wrap:wrap;gap:5px 11px;border-top:1px solid var(--reply-line);margin-top:12px;padding-top:9px;align-items:baseline;color:var(--reply-accent);font-size:11px;line-height:1.6}\n#latest .native-flow-root .native-flow-refs span{font-weight:650}\n#latest .native-flow-root .native-flow-refs a{font-size:inherit;display:inline-block;padding:6px 0;min-height:32px}\n#latest .native-flow-root .reply-table{width:100%;max-width:100%;overflow-x:auto;border:1px solid var(--reply-line);border-radius:10px;margin:12px 0}\n#latest .native-flow-root table{border-collapse:collapse;width:100%;font-size:.89em;line-height:1.5}\n#latest .native-flow-root th,#latest .native-flow-root td{padding:9px 10px;text-align:left;vertical-align:top;min-width:74px;border-bottom:1px solid var(--reply-line)}\n#latest .native-flow-root th{background:var(--reply-surface);font-weight:700;color:var(--reply-accent)}\n#latest .native-flow-root tr:last-child td{border-bottom:0}\n#latest .native-flow-root .reply-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n#latest .native-flow-root .reply-kpi{min-width:0;padding:10px;border:1px solid var(--reply-line);border-radius:12px}\n#latest .native-flow-root pre{max-width:100%;overflow-x:auto}\n#latest .native-flow-root [hidden]{display:none!important}\n@media(min-width:701px){#latest .native-flow-root .native-flow-pictures:has(figure:nth-child(2)){grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}}\n@media(max-width:360px){#latest .native-flow-root{--editorial-inset:10px;font-size:14px}#latest .native-flow-root .reply-kpis{grid-template-columns:1fr}}\n";

