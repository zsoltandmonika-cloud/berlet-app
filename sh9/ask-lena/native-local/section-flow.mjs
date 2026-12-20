// Presentation only. Frozen media engine is not imported or modified here.
export function parseNativeSections(value,partial=false){
 const text=String(value??'').replace(/\r\n?/g,'\n');
 const groups=[];const used=new Set();let current=null,fence='',seq=0;
 const newGroup=(id,explicit=false)=>{let key=id||'auto-'+(++seq);while(used.has(key))key='auto-'+(++seq);used.add(key);current={id:key,explicit,lines:[],subjects:[],imageSources:[]};groups.push(current);return current};
 const heading=line=>/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1]||(/^\s*\*\*((?:\d+[.)]|#\d+)\s+.+?)\*\*\s*$/.exec(line)?.[1]||'');
 let hasExplicit=false;
 for(const line of text.split('\n')){
  const fm=/^\s*(\x60{3,}|~{3,})/.exec(line);
  if(fm){if(!fence)fence=fm[1][0];else if(fence===fm[1][0])fence='';(current||newGroup()).lines.push(line);continue}
  if(!fence){
   const section=/^\s*\[\[section:([a-z][a-z0-9-]{0,39})\]\]\s*$/i.exec(line);
   if(section){hasExplicit=true;newGroup(section[1].toLowerCase(),true);continue}
   const bind=/^\s*\[\[section-image:([a-z][a-z0-9-]{0,39})\|(https:\/\/[^\s\]]+)\]\]\s*$/i.exec(line);
   if(bind){if(current?.id===bind[1].toLowerCase())current.imageSources.push(bind[2]);continue}
   if(partial&&/^\s*\[\[(?:section(?:-image)?|photo(?:-search)?)(?::[^\r\n]*)?$/i.test(line)&&!line.includes(']]'))continue;
   const photo=/^\s*\[\[photo(?:-search)?:([^\]\r\n]+)\]\]\s*$/i.exec(line);
   if(photo){(current||newGroup()).subjects.push(photo[1].trim());continue}
   const title=heading(line);
   if(title&&!hasExplicit&&current?.lines.some(x=>x.trim()))newGroup();
  }
  (current||newGroup()).lines.push(line);
 }
 return groups.filter(g=>g.lines.some(x=>x.trim())).map(g=>{
  const lines=g.lines.slice();while(lines.length&&!lines[0].trim())lines.shift();
  const markdown=lines.join('\n').trim(),title=heading(lines[0]||'');
  if(title)lines.shift();
  const body=lines.join('\n').trim();
  const norm=title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const isSource=/^(?:🔎\s*)?(?:felhasznalt\s+)?forrasok\b|^hivatkozasok\b|^sources\b|^references\b/.test(norm);
  const links=[...body.matchAll(/\]\((https:\/\/[^\s)]+)\)/g)].map(m=>m[1]);
  return {id:g.id,title,body,markdown,subjects:[...new Set(g.subjects)],imageSources:[...new Set(g.imageSources)],links:[...new Set(links)],isSource};
 });
}
export function bindNativeSectionMedia(sections,media){
 const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const urlKey=v=>{try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)return '';u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||/^(fbclid|gclid)$/i.test(k)||(/^(www\.)?rhb\.ch$/i.test(u.hostname)&&/\/bernina-express\/?$/.test(u.pathname)&&/^tabs-[a-z0-9]+$/i.test(k)))u.searchParams.delete(k);u.pathname=u.pathname.replace(/\/+$/,'')||'/';return u.href}catch{return ''}};
 const pathText=v=>{try{return norm(decodeURIComponent(new URL(v).pathname))}catch{return ''}};
 const phrase=(whole,part)=>part.length>=3&&(' '+whole+' ').includes(' '+part+' ');
 const active=sections.filter(s=>!s.isSource).map(s=>({...s,explicit:new Set(s.imageSources.map(urlKey).filter(Boolean)),cited:new Set(s.links.map(urlKey).filter(Boolean)),names:[...s.subjects.map(norm),norm(s.title).replace(/^\d+\s+/,'')].filter(n=>n.length>=3)}));
 const bound=[],unbound=[];
 for(const d of media){
  const key=urlKey(d.source),label=norm(d.label),path=pathText(d.source);
  let candidates=key?active.filter(s=>s.explicit.has(key)):[];
  let method='explicit';
  if(!candidates.length){candidates=active.filter(s=>s.names.some(n=>phrase(label,n)||phrase(path,n)));method='subject'}
  if(!candidates.length&&key){candidates=active.filter(s=>s.cited.has(key));method='unique-source'}
  if(candidates.length===1){bound.push({...d,sectionId:candidates[0].id,matchMethod:method});}
  else unbound.push(d);
 }
 return {bound,unbound};
}

export function prepareNativeMedia(sections,gallery,liveRows=[],includeUnassigned=false){
 const primary=bindNativeSectionMedia(sections,gallery);
 const live=bindNativeSectionMedia(sections,liveRows);
 const seen=new Set(),bound=[];
 for(const d of [...primary.bound,...live.bound]){
  const key=d.image||d.source+'|'+d.label;
  if(seen.has(key))continue;seen.add(key);bound.push(d);
 }
 const unbound=primary.unbound.filter(d=>!seen.has(d.image||d.source+'|'+d.label));
 const displaySections=[...sections];
 if(includeUnassigned&&unbound.length&&sections.some(s=>!s.isSource)){
  let id='native-additional-source-images';while(displaySections.some(s=>s.id===id))id+='-x';
  displaySections.push({id,title:'További forrásképek',body:'A kutatás során letöltött további képek, külön szekcióhoz rendelés nélkül.',markdown:'',subjects:[],imageSources:[],links:[],isSource:false});
  for(const d of unbound){const key=d.image||d.source+'|'+d.label;if(seen.has(key))continue;seen.add(key);bound.push({...d,sectionId:id,matchMethod:'source-gallery'})}
 }
 return {sections:displaySections,bound,unbound};
}
