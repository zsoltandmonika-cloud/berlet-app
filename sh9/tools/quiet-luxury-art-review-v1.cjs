'use strict';
// Self-contained art-only review: no production scripts, profiles, records or live requests.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'artifacts','quiet-luxury-art-review');
const read=p=>{const f=path.resolve(root,p);assert(f.startsWith(root+path.sep));return fs.readFileSync(f)};
const j=JSON.parse(read('sh9/shared/quiet-luxury-v2/manifest.json'));
const reg=JSON.parse(read('sh9/shared/quiet-luxury-hero-registry-v1.json'));
const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const sourceFiles=new Map();
function asset(p){const v=read(p),ext=path.extname(p);assert(['.svg','.webp'].includes(ext));if(ext==='.svg'){const s=v.toString();assert(/^<svg\b/.test(s));assert(!/<script\b|\bon\w+\s*=|<foreignObject\b/i.test(s),'active SVG rejected');}else assert(v.toString('ascii',0,4)==='RIFF'&&v.toString('ascii',8,12)==='WEBP');sourceFiles.set(p,crypto.createHash('sha256').update(v).digest('hex'));return 'data:'+(ext==='.svg'?'image/svg+xml':'image/webp')+';base64,'+v.toString('base64')}
const profiles=['m','z'];
const card=(url,label)=>'<figure><img alt="'+escape(label)+'" src="'+url+'"><figcaption>'+escape(label)+'</figcaption></figure>';
const pair=(title,status,files)=>'<section><h2>'+escape(title)+'</h2><p class="status">'+escape(status)+'</p><div class="pair">'+profiles.map(p=>card(asset(files[p]),p==='m'?'Rose Gold Champagne':'Platinum Silver Graphite')).join('')+'</div></section>';
let body='';
body+=pair('SHO · eredeti monogram','Pilot: vektoros logó, nem végleges HD hero',{m:j.preservedSpecialAssets.sho.m.path,z:j.preservedSpecialAssets.sho.z.path});
body+=pair('HealthHub · Egészség','Pilotban bekötött HD WebP-jelölt, vizuális elfogadásra vár',j.preservedSpecialAssets.health);
for(const mod of j.modules){
 const entry=[...reg.modules,...reg.submodules].find(x=>x.id===mod.id);
 let status=entry?.status||mod.status;
 if(mod.id==='family-guard')status='Csak művészeti jelölt; a tényleges Family Guard kompakt fejlécet használ, nincs nagy Hero-kép.';
 if(mod.id==='contacts')status='Jelölt; külön Kapcsolatok útvonal nincs igazolva, nem azonos a Smart Connecttel.';
 body+=pair(mod.id,status,mod.nativeCandidate?.assets||mod.assets);
 if(mod.nativeCandidate)body+=pair(mod.id+' · 16:9 master','Tartalék master; a pilot a fenti natív képarányt használja.',mod.assets);
}
const sprites=Object.fromEntries(profiles.map(p=>{const file=j.profiles[p].iconSprite;const s=read(file).toString();sourceFiles.set(file,crypto.createHash('sha256').update(s).digest('hex'));return [p,{defs:s.match(/<defs>[\s\S]*?<\/defs>/)?.[0],symbols:new Map([...s.matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)].map(m=>[m[1],m[2]]))}]}));
assert.equal(j.iconIds.length,42);assert.equal(j.modules.length,31);
for(const p of profiles){assert(sprites[p].defs);assert.equal(sprites[p].symbols.size,j.iconIds.length);assert(!/<script\b|\bon\w+\s*=|<foreignObject\b/i.test(read(j.profiles[p].iconSprite).toString()))}
body+='<section><h2>42 ikon × 2 színvilág</h2><p class="status">V2 jelöltek, nem a teljes alkalmazásban aktív ikonok.</p><div class="icons">';
for(const id of j.iconIds){body+='<article><div class="pair">'+profiles.map(p=>{assert(sprites[p].symbols.has(id));const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'+sprites[p].defs+sprites[p].symbols.get(id)+'</svg>';return card('data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),p==='m'?'Rose Gold':'Silver')}).join('')+'</div><strong>'+escape(id)+'</strong></article>'}
body+='</div></section>';
assert(reg.protectedArtwork.some(x=>x.id==='lena-cookbook-studio'&&x.excludeFromHeroReplacement));
assert(reg.protectedArtwork.some(x=>x.id==='shopping-merchant-logos'&&x.preserveAssets));
const html='<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>SHO · Quiet Luxury · Artwork Review</title><style>*{box-sizing:border-box}body{margin:0;background:#111720;color:#eef2f6;font:15px/1.5 system-ui}main{max-width:1180px;margin:auto;padding:20px}h1{font-size:clamp(23px,4vw,36px);margin-bottom:5px}h2{font-size:18px;margin:0}section{border-top:1px solid #ffffff25;margin-top:24px;padding-top:16px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{min-width:0;margin:0;text-align:center}img{display:block;width:100%;height:auto;max-height:420px;object-fit:contain;background:#191c22;border:1px solid #ffffff24;border-radius:16px}figcaption,.status{font-size:12px;color:#b9c4d0}figcaption{padding:5px}.icons{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px}.icons article{text-align:center}.icons .pair{gap:4px}.icons figcaption{font-size:10px}.icons strong{font-size:12px;overflow-wrap:anywhere}.intro{color:#d8b8ad}.protected{padding:10px 0;color:#b9c4d0}@media(max-width:500px){main{padding:12px}.pair{gap:6px}.icons{grid-template-columns:repeat(2,minmax(0,1fr))}}</style></head><body><main><h1>Golden Standard · Quiet Luxury</h1><p class="intro">Rose Gold Champagne / Platinum Silver Graphite · eredeti repository-fájlokból összeállított offline látványreview.</p><p>Ez nem működő SHO alkalmazás és nem végleges HD jóváhagyás. Az aktív és a még be nem kötött jelöltek állapota külön feltüntetve. Nincs hálózati kapcsolat vagy személyes adat.</p><p class="protected">Védett eredeti elemek: Léna Cookbook Studio interaktív Hero, falióra, fűszerlista; Shopping áruházlogók. Nem kerültek lecserélésre és nem szerepelnek a jelöltcsomagban.</p>'+body+'</main></body></html>';
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'quiet-luxury-art-review.html'),html);
const report={schema:1,sourceCommit:process.env.GITHUB_SHA||null,heroCandidates:62,nativeAspectCandidates:8,specialAssets:4,iconVariants:84,files:[...sourceFiles].map(([path,sha256])=>({path,sha256})),status:'artwork review only; not owner approval'};
fs.writeFileSync(path.join(out,'asset-checks.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({heroCandidates:62,nativeAspectCandidates:8,specialAssets:4,iconVariants:84,sourceFiles:sourceFiles.size,htmlBytes:Buffer.byteLength(html)}));
