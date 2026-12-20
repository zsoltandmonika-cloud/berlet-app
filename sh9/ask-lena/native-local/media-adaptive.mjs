// Adaptive successor reconstructed from the user-supplied v0.14 source and v0.15 upgrade.
// Original installed v0.15 remains untouched. Public IPv4 pinning, HTTPS and byte limits retained.
import { writeFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';
import { availableParallelism } from 'node:os';

const jobs = new Map(), queue = [];
let richVisual=false,visualOff=false,liveImageSink=null;
export function configureAdaptiveMedia(intent,sink=null){richVisual=intent===true||intent==='rich';visualOff=intent==='off';liveImageSink=typeof sink==='function'?sink:null}
export function selectAdaptiveImages(images,rich=richVisual){
 if(!images?.length)return [];
 const top=images[0].score||0,seen=new Set(),labels=new Set();
 return images.filter((x,i)=>{
  const label=String(x.label||'').trim().toLowerCase();
  const key=x.data||x.url;
  if(!key||seen.has(key))return false;
  const generic=!label||/^(?:page metadata|structured image)$/.test(label);
  const selected=i===0||(rich?x.score>=Math.max(20,top*.55):!generic&&!labels.has(label)&&x.score>=Math.max(45,top*.90));
  if(!selected)return false;
  seen.add(key);if(label)labels.add(label);return true;
 });
}
const cpu=Math.max(2,availableParallelism());
export function sourceConcurrency(pending,cores=cpu){return Math.min(Math.max(4,Math.min(12,cores)),Math.max(4,Math.ceil(Math.sqrt(Math.max(0,pending)))*2))}
const adaptiveConcurrency=()=>sourceConcurrency(active+queue.length);
const latency={page:2500,image:2500};
export function downloadDeadline(kind,observed=latency[kind]){return Math.round(Math.max(kind==='page'?7000:8000,Math.min(kind==='page'?20000:24000,observed*4+2000)))}
function observeLatency(kind,ms){latency[kind]=latency[kind]*.7+Math.max(100,ms)*.3}
export function candidateBudget(images,rich=richVisual){
 const top=images[0]?.score||0;
 const plausible=images.filter(x=>x.score>=Math.max(20,top*.45)).length;
 return Math.min(images.length,Math.max(3,Math.min(rich?12:7,plausible+2)));
}
export function alternativeBudget(options,rich=richVisual){return Math.min(options.length,Math.max(2,Math.min(rich?6:4,options.filter(x=>x.score>=Math.max(2,(options[0]?.score||0)*.6)).length)))}
const imageQueue=[];let imageActive=0;
function pumpImages(){
 const limit=Math.min(16,Math.max(6,Math.ceil(cpu*1.25)));
 while(imageActive<limit&&imageQueue.length){const item=imageQueue.shift();imageActive++;Promise.resolve().then(item.fn).then(item.resolve,item.reject).finally(()=>{imageActive--;pumpImages()})}
}
function withImageSlot(fn){return new Promise((resolve,reject)=>{imageQueue.push({fn,resolve,reject});pumpImages()})}
async function boundedLookup(host,deadline){
 let timer;
 try{return await Promise.race([lookup(host,{family:4,all:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('DNS timeout')),Math.max(1,deadline-Date.now()))})])}finally{clearTimeout(timer)}
}

let active = 0, started = 0, firstSource = null, firstImage = null;
const elapsed = () => ((performance.now()-started)/1000).toFixed(3);
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function begin(){ started=performance.now(); }

function publicV4(ip){
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}

function urlOf(raw,base){
 try{
 if(typeof raw!=='string'||!raw.trim())return null;
 const u=new URL(raw.replace(/&amp;/g,'&'),base);
 if(u.protocol!=='https:'||u.port||u.username||u.password||isIP(u.hostname)||!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)||/\.(local|internal|localhost|test|invalid)$/i.test(u.hostname))return null;
 if([...u.searchParams.keys()].some(k=>/^(?:api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|password|session[_-]?id|secret|credential|auth[_-]?token)$/i.test(k)))return null;
 u.hash='';return u;
 }catch{return null;}
}

async function read(raw,kind,redirects=0,deadline=Date.now()+downloadDeadline(kind)){
 const readStarted=Date.now();
 const u=urlOf(raw);
 if(!u||redirects>3||Date.now()>=deadline)throw Error('URL blocked or timeout');
 const addresses=await boundedLookup(u.hostname,deadline);
 if(!addresses.length||addresses.some(a=>!publicV4(a.address)))throw Error('Non-public address');
 const ip=addresses[0].address,left=deadline-Date.now();
 if(left<=0)throw Error('Timeout');
 const max=kind==='page'?4194304:8388608;

 const result=await new Promise((resolve,reject)=>{
 const req=get(u,{
 family:4,agent:false,
 lookup:(_h,o,cb)=>o?.all?cb(null,[{address:ip,family:4}]):cb(null,ip,4),
 signal:AbortSignal.timeout(left),
 headers:{Accept:kind==='page'?'text/html':'image/avif,image/webp,image/png,image/jpeg,image/gif'}
 },res=>{
 const status=res.statusCode??0;
 const type=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();
 if([301,302,303,307,308].includes(status)&&res.headers.location){
 res.destroy();resolve({redirect:res.headers.location});return;
 }
 if(status!==200||(kind==='page'?!['text/html','application/xhtml+xml'].includes(type):!/^image\/(jpeg|png|webp|avif|gif)$/.test(type))){
 res.destroy();reject(Error('HTTP/type '+status+' '+type));return;
 }
 const chunks=[];let size=0;
 res.on('data',c=>{
 size+=c.length;
 if(size>max){res.destroy(Error('Size limit'));return;}
 chunks.push(c);
 });
 res.on('end',()=>resolve({body:Buffer.concat(chunks),type,url:u.href}));
 res.on('error',reject);
 res.on('aborted',()=>reject(Error('Aborted')));
 });
 req.on('error',reject);
 });

 if(result.redirect){
 const next=urlOf(result.redirect,u);
 if(!next)throw Error('Redirect blocked');
 return read(next.href,kind,redirects+1,deadline);
 }
 observeLatency(kind,Date.now()-readStarted);
 return result;
}

function attrs(tag){
 const a={};
 for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))
 a[m[1].toLowerCase()]=m[2]??m[3]??m[4];
 return a;
}

export function candidates(html,base,title){
 const found=new Map();
 const terms=String(title).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[];

 function add(raw,label='',score=0){
 const u=urlOf(raw,base);
 if(!u||/logo|favicon|sprite|placeholder|\.svg(\?|$)/i.test(u.href+' '+label))return;
 const hay=(u.href+' '+label).toLowerCase();
 score+=terms.filter(t=>hay.includes(t)).length*12;
 if(!found.has(u.href)||found.get(u.href).score<score)
 found.set(u.href,{url:u.href,label,score});
 }

 for(const m of html.matchAll(/<meta\b[^>]*>/gi)){
 const a=attrs(m[0]);
 if(/^(og:image|og:image:secure_url|twitter:image)$/i.test(a.property||a.name||''))
 add(a.content,'Page metadata',40);
 }

 for(const m of html.matchAll(/<img\b[^>]*>/gi)){
 const a=attrs(m[0]);
 const label=a.alt||a.title||'';
 add(a['data-src']||a.src,label,20);
 const set=a['data-srcset']||a.srcset;
 if(set)add(set.split(',').pop()?.trim().split(/\s+/)[0],label,25);
 }

 function walk(o){
 if(!o||typeof o!=='object')return;
 if(o['@type']==='ImageObject')add(o.contentUrl||o.url,o.caption||o.name||'',45);
 if(typeof o.image==='string')add(o.image,'Structured image',35);
 Object.values(o).forEach(walk);
 }

 for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
 try{walk(JSON.parse(m[1]));}catch{}
 }
 return [...found.values()].sort((a,b)=>b.score-a.score);
}

async function scan(source){
 const t=performance.now();
 try{
 const p=await read(source.url,'page');
 const images=candidates(p.body.toString('utf8'),p.url,source.title);
 console.log('MEDIA_CANDIDATES:',source.title,images.length,((performance.now()-t)/1000).toFixed(3));
 const targets=images.slice(0,candidateBudget(images));
 const selectedURLs=new Set(selectAdaptiveImages(targets).map(x=>x.url));
 const settled=await Promise.allSettled(targets.map(i=>withImageSlot(async()=>{
 const r=await read(i.url,'image');
 if(firstImage===null){
 firstImage=elapsed();
 console.log('FIRST_IMAGE_SECONDS:',firstImage);
 }
 const result={...i,data:`data:${r.type};base64,${r.body.toString('base64')}`};
 if(selectedURLs.has(i.url))try{liveImageSink?.({...source,images:[result]})}catch{}
 return result;
 })));
 const available=settled.filter(x=>x.status==='fulfilled').map(x=>x.value);
 const selected=available.filter(x=>selectedURLs.has(x.url));
 return {...source,images:selected.length?selected:selectAdaptiveImages(available)};
 }catch(e){
 console.log('MEDIA_SKIP:',source.title,e.message);
 return {...source,images:[]};
 }
}

function pump(){
 while(active<adaptiveConcurrency()&&queue.length){
 const {source,done}=queue.shift();
 active++;
 scan(source).then(done,()=>done({...source,images:[]})).finally(()=>{active--;pump();});
 }
}


const pool=new Map(), cited=new Map();
let early=0, firstEarly=null;

export function normalizeSource(raw){
 const u=urlOf(raw);
 if(!u)return null;

 for(const k of [...u.searchParams.keys()]){
  if(/^utm_|^(fbclid|gclid)$/i.test(k)||
    (/^(www\.)?rhb\.ch$/i.test(u.hostname)&&
     /\/bernina-express\/?$/.test(u.pathname)&&
     /^tabs-[a-z0-9]+$/i.test(k)))
      u.searchParams.delete(k);
 }
 return u.href;
}

export function isPage(url){
 const u=new URL(url);
 // Commons File: description pages are HTML even when the path ends in .jpg.
 if(/(^|\.)wikimedia\.org$/i.test(u.hostname)&&/^\/wiki\/File:/i.test(u.pathname))return true;
 return !/\.(pdf|zip|docx?|xlsx?|pptx?|jpe?g|png|gif|webp|avif|svg|mp4)$/i.test(u.pathname);
}

function remember(raw,title){
 const url=normalizeSource(raw);
 if(!url)return null;

 let s=pool.get(url);

 if(!s){
  s={
   url,
   title:String(title||new URL(url).pathname.split('/').filter(Boolean).pop()||new URL(url).hostname).slice(0,180)
  };
  pool.set(url,s);
 }else if(title){
  s.title=String(title).slice(0,180);
 }
 return s;
}

function launch(s,priority=false){
 if(!isPage(s.url))
  return Promise.resolve({...s,images:[]});

 if(jobs.has(s.url))return jobs.get(s.url);
 if(firstSource===null)firstSource=elapsed();

 const task=new Promise(done=>{
  const job={source:s,done};
  priority?queue.unshift(job):queue.push(job);
 });

 jobs.set(s.url,task);
 console.log('MEDIA_SOURCE_AT:',elapsed(),s.title);
 pump();
 return task;
}

export function addSource(raw,title){
 if(!started||visualOff)return;
 const s=remember(raw,title);
 if(!s)return;
 cited.set(s.url,s);
 launch(s,true);
}

function visit(o){
 if(!o||typeof o!=='object')return;

 if(o.type==='url_citation')
  addSource(o.url,o.title);

 if(o.type==='web_search_call'&&o.status==='completed'&&o.action){
  const a=o.action;
  const rows=[
   ...(Array.isArray(a.sources)?a.sources:[]),
   ...(a.type==='open_page'&&a.url?[{url:a.url}]:[])
  ];

  for(const r of rows){
   const s=remember(r?.url,r?.title);

   if(s&&active+queue.length<adaptiveConcurrency()&&isPage(s.url)&&!jobs.has(s.url)){
    early++;
    if(firstEarly===null)firstEarly=elapsed();
    console.log('EARLY_SOURCE_AT:',elapsed(),s.title);
    launch(s);
   }
  }
 }

 for(const v of Object.values(o))
  if(v&&typeof v==='object')visit(v);
}

export function onEvent(e){
 if(visualOff)return;
 if(['response.output_text.annotation.added',
     'response.output_item.done',
     'response.completed'].includes(e?.type))
  visit(e);
}

const stop=new Set('https www html page route routes train trains railway rail travel journey official experience express great scenic tours information tickets excursions english index download content'.split(' '));

function terms(s){
 return new Set(String(s)
  .normalize('NFKD')
  .replace(/\p{M}/gu,'')
  .toLowerCase()
  .match(/[a-z0-9]{4,}/g)
  ?.filter(x=>!stop.has(x))||[]);
}

export function matchScore(a,b){
 const x=terms(a.title+' '+new URL(a.url).pathname+' '+(a.context||''));
 const y=terms(b.title+' '+new URL(b.url).pathname);
 return [...x].filter(t=>y.has(t)).length;
}
export async function finish(text){
 if(visualOff)return false;
 const textAt=elapsed();

 for(const line of text.split('\n')){
  for(const m of line.matchAll(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g)){
   const url=normalizeSource(m[2]);
   if(!url)continue;

   if(!cited.has(url))addSource(m[2],m[1]);

   const s=cited.get(url);
   if(s)s.context=line.replace(/https?:\/\/[^\s)]+/g,'').slice(0,600);
  }
 }

 // Explicit image source markers may trigger retrieval only for URLs in the observed search pool.
 for(const m of text.matchAll(/\[\[section-image:[a-z][a-z0-9-]{0,39}\|(https:\/\/[^\s\]]+)\]\]/gi)){
  const url=normalizeSource(m[1]);if(url&&pool.has(url))addSource(url,pool.get(url).title);
 }
 const refs=[...cited.values()];
 const primary=await Promise.all(refs.map(s=>launch(s,true)));
 const used=new Set(refs.map(s=>s.url));

 const results=await Promise.all(primary.map(async(r,i)=>{
  const ref=refs[i];
  if(r.images.length)return {...r,title:ref.title};

  const options=[...pool.values()]
   .filter(s=>!used.has(s.url)&&isPage(s.url)&&
    new URL(s.url).hostname!==new URL(ref.url).hostname)
   .map(s=>({s,score:matchScore(ref,s)}))
   .filter(x=>x.score>=2)
   .sort((a,b)=>b.score-a.score);

  const alternates=options.filter(x=>!used.has(x.s.url)).slice(0,alternativeBudget(options));
  for(let n=0;n<alternates.length;n+=2){
   const wave=alternates.slice(n,n+2).filter(x=>!used.has(x.s.url));
   for(const {s} of wave)used.add(s.url);
   const attempts=await Promise.all(wave.map(({s})=>launch(s,true)));
   const alt=attempts.find(x=>x.images.length);
   if(alt)return {...alt,title:ref.title+' | Alternative: '+alt.title};
  }

  return {...r,title:ref.title};
 }));

 console.log('SOURCE_POOL_COUNT:',pool.size);
 console.log('EARLY_PREFETCH_COUNT:',early);
 console.log('FIRST_EARLY_SOURCE_SECONDS:',firstEarly??'NONE');
 console.log('CITED_SOURCE_COUNT:',refs.length);
 console.log('COVERED_CITATION_COUNT:',results.filter(r=>r.images.length).length);
 const cards=results.map(r=>`<section><h2><a href="${esc(r.url)}" rel="noreferrer">${esc(r.title)}</a></h2><div class="grid">${r.images.map(i=>`<article><img src="${i.data}" onload="this.nextElementSibling.textContent=this.naturalWidth+' x '+this.naturalHeight" onerror="this.nextElementSibling.textContent='Load failed'"><p>Loading</p><p>${esc(i.label)}</p></article>`).join('')}</div></section>`).join('');

 writeFileSync('sho-rich-v016-preview.html',`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><title>SHO v0.16 QA</title><style>body{background:#101114;color:#eee;font:16px Arial;padding:24px}h1,a{color:#d5b29a}pre{white-space:pre-wrap;font:inherit;line-height:1.55}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:15px}article{background:#202126;border:1px solid #444;border-radius:14px;overflow:hidden}img{width:100%;height:220px;object-fit:cover}p{padding:0 12px}</style><h1>SHO Native Rich Hybrid v0.16</h1><pre>${esc(text)}</pre>${cards}<p>Private QA only; image rights not validated.</p>`);

 console.log('TEXT_DONE_SECONDS:',textAt);
 console.log('FIRST_SOURCE_SECONDS:',firstSource??'NONE');
 console.log('FIRST_IMAGE_SECONDS_FINAL:',firstImage??'NONE');
 console.log('SOURCE_COUNT:',jobs.size);
 console.log('DOWNLOADED_IMAGE_COUNT:',results.reduce((n,r)=>n+r.images.length,0));
 console.log('RICH_READY_SECONDS:',elapsed());
 console.log('PREVIEW_READY');
}

export function __shoLiveJobs(){return Array.from(jobs.entries())}
