// Local-only transport for the actual Ask Lena 2 application page.
// No cloud deploy, credential export, external listener, or paid fallback.
import {createServer} from 'node:http';
import {fork,spawn} from 'node:child_process';
import {readFileSync,createReadStream,existsSync,realpathSync,statSync,mkdtempSync,rmSync} from 'node:fs';
import {dirname,join,resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {record,revision,telemetryDir} from './telemetry.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const root=realpathSync(resolve(here,'../../..'));
const buildRevision=revision(root);
const mode=process.env.SHO_NATIVE_MODE||'sol';
if(!['sol','astra','reverse'].includes(mode))throw Error('Invalid Native mode');
const model=mode==='sol'?'gpt-6.2-sol':'gpt-6.3-astra';
const fastPrep=process.env.SHO_NATIVE_FAST_PREP==='1';
const appPath=join(root,'sh9','ask-lena','index.html');
const devkit=process.argv[2];
const selfTest=process.argv.includes('--self-test');
const csrf=randomBytes(32).toString('hex');
const appURL='/sh9/ask-lena/index.html';
const original=readFileSync(appPath,'utf8');
function once(text,old,replacement){
 if(text.split(old).length!==2)throw Error('Ask Lena UI anchor mismatch: '+old.slice(0,65));
 return text.replace(old,()=>replacement);
}
function localPage(text,token){
 text=once(text,'const cognitiveMax=new URLSearchParams(location.search).get(\'engine\')===\'max\';',
 'const cognitiveMax=false; const nativeLocal=true; const nativeCsrf='+JSON.stringify(token)+';');
 text=once(text,'async function request(path,options={}){',
 'async function request(path,options={}){\n if(nativeLocal){\n if(path===\'/init\'||path===\'/status\')return fetch(\'/__native/status\',{cache:\'no-store\',signal:options.signal});\n if(path===\'/ask\'){const b=JSON.parse(options.body||\'{}\');return fetch(\'/__native/ask\',{method:\'POST\',signal:options.signal,headers:{\'Content-Type\':\'application/json\',\'X-SHO-Local\':nativeCsrf},body:JSON.stringify({question:b.question}),cache:\'no-store\'});}\n return Response.json({error:\'Native Local pilot: csak nyilvános keresés érhető el.\'});\n }');
 text=once(text,"question:q+'\\n\\n[Asszisztensi válaszadási irányelvek]\\n'+expertInstruction(selectedTopic),assistant:",
 "question:q,assistant:");
 text=once(text,"else if(plan){msg('Személyes adatok lekérése…');d=await familyAnswer(plan)}",
 "else if(plan){throw Error('A Native Local pilot kizárólag nyilvános kérdéseket fogad; személyes adatok nem kerülnek továbbításra.')}");
 text=once(text,'function status(d){',
 "function status(d){\n if(nativeLocal){ready=!!d.ready;$('settings').hidden=true;$('login').hidden=true;$('recovery').hidden=ready;$('state').hidden=false;$('state').textContent=ready?'Native Local · helyi Bridge kész · előfizetési ellenőrzés kéréskor':(d.error||'A helyi Bridge nem elérhető.');syncSendButton();return;}");
 text=once(text,'function normalizeMedia(row){',
 "function normalizeMedia(row){\n if(nativeLocal&&/^\\/__native\\/image\\/[a-f0-9]{32}\\/\\d+$/.test(row?.image||'')){const source=publicPreviewURL(row.source);return source?{...row,source,image:row.image,label:String(row.label||new URL(source).hostname)}:null;}");
 text=once(text,'function replyPhoto(host,kind,subject,question,topic){',
 "function nativeFlowAssign(groups,media){\n const norm=v=>String(v||'').normalize('NFD').replace(/\\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();\n // Inputs are already validated public HTTPS URLs. Match exact links, not domain-only guesses.\n const urlKey=v=>String(v||'').split('#')[0].replace(/\\/$/,'');\n const pathText=v=>{try{return norm(decodeURIComponent(String(v||'').replace(/^https:\\/\\/[^/?#]+/i,'').split(/[?#]/)[0]))}catch{return ''}};\n const phrase=(whole,part)=>part.length>=3&&(' '+whole+' ').includes(' '+part+' ');\n const active=groups.map((g,i)=>({i,heading:norm(g.heading).replace(/^\\d+\\s+/,''),subjects:g.subjects.map(norm).filter(Boolean),links:new Set(g.links.map(urlKey).filter(Boolean))})).filter(g=>!/^(?:felhasznalt )?forrasok\\b|^hivatkozasok\\b|^sources\\b|^references\\b|^keptalalatok\\b/.test(g.heading));\n const assignments=[],used=new Set();\n const pick=(d,index,allowSource)=>{\n  const label=norm(d.label),path=pathText(d.source),source=urlKey(d.source);\n  const markerMatches=active.flatMap(g=>g.subjects.map((subject,j)=>({g,j,subject}))).filter(x=>phrase(label,x.subject)||phrase(path,x.subject));\n  if(markerMatches.length===1)return {group:markerMatches[0].g.i,slot:markerMatches[0].j,index};\n  if(markerMatches.length>1)return null;\n  const headingMatches=active.filter(g=>g.heading&&((phrase(label,g.heading)||phrase(path,g.heading))||(label.length>=5&&phrase(g.heading,label))));\n  if(headingMatches.length===1)return {group:headingMatches[0].i,slot:null,index};\n  if(headingMatches.length>1||!allowSource||!source)return null;\n  const sourceMatches=active.filter(g=>g.heading&&g.links.has(source));\n  if(sourceMatches.length===1)return {group:sourceMatches[0].i,slot:null,index};\n  return null;\n };\n for(const allowSource of [false,true])for(let i=0;i<media.length;i++){\n  if(used.has(i))continue;\n  const a=pick(media[i],i,allowSource);if(!a)continue;\n  if(assignments.some(x=>x.group===a.group))continue;\n  assignments.push(a);used.add(i);\n }\n return assignments;\n}\nfunction placeNativeFlowMedia(host,question){\n const slots=[...host.querySelectorAll('[data-native-flow-subject]')];\n if(!question||privatePhotoQuestion(question)){for(const node of slots)node.remove();return}\n const groups=[];let group={heading:'',nodes:[],slots:[]};\n for(const node of [...host.children]){\n  if(/^H[345]$/.test(node.tagName)){\n   if(group.nodes.length||group.heading)groups.push(group);\n   group={heading:node.textContent.trim(),nodes:[node],slots:[]};\n  }else{group.nodes.push(node);if(node.hasAttribute('data-native-flow-subject'))group.slots.push(node)}\n }\n if(group.nodes.length||group.heading)groups.push(group);\n const meta=groups.map(g=>({heading:g.heading,subjects:g.slots.map(n=>n.dataset.nativeFlowSubject),links:g.nodes.flatMap(n=>[...n.querySelectorAll('a[href]')].map(a=>a.href))}));\n const images=nativeReplyMedia.filter(x=>!usedNativeMedia.has(x.image));\n for(const a of nativeFlowAssign(meta,images)){\n  const g=groups[a.group],d=images[a.index],slot=a.slot===null?null:g.slots[a.slot];\n  if(!g||!d||usedNativeMedia.has(d.image))continue;\n  const figure=makeReplyFigure(d,slot?.dataset.nativeFlowSubject||d.label,host);\n  if(slot)slot.replaceWith(figure);else g.nodes.at(-1)?.after(figure);\n  usedNativeMedia.add(d.image);\n }\n for(const node of slots)node.remove();\n}\nfunction replyPhoto(host,kind,subject,question,topic){\n if(nativeLocal){if(!question||privatePhotoQuestion(question))return false;const key=String(subject||'').trim();if(!key)return false;const slot=replyNode('span');slot.dataset.nativeFlowSubject=key;slot.hidden=true;host.append(slot);return true;}");
 text=once(text," const other=nativeReplyMedia.filter(x=>!usedNativeMedia.has(x.image));",
 " if(nativeLocal)placeNativeFlowMedia(host,question);\n const other=nativeReplyMedia.filter(x=>!usedNativeMedia.has(x.image));");
 text=once(text,'function renderLilliStamp(d){',
 "function renderLilliStamp(d){\n if(d?.engine==='Native Local'){const stamp=$('lilliStamp');stamp.hidden=false;stamp.textContent=d.media?.length?'Lilli · '+d.media.length+' forráskép':'Lilli · nincs megjeleníthető kép';stamp.classList.toggle('work-warning',!d.media?.length);if(d.nativeMetrics){const m=d.nativeMetrics;const sec=v=>Number.isFinite(v)?v.toFixed(2)+' mp':'nem mért';stamp.title='Első szöveg: '+sec(m.firstText)+' · teljes szöveg: '+sec(m.textSeconds)+' · média: '+sec(m.richSeconds-m.textSeconds)+' · teljes: '+sec(m.bridgeTotal)+' · webhívások: '+m.webCalls;}return;}");
 text=once(text,"function renderGoogleUsage(data){",
 "function renderGoogleUsage(data){\n if(nativeLocal){$('googleSourceStamp').hidden=true;$('googleUsage').hidden=true;return;}");
 // Native-only progressive preview, using the existing safe Markdown renderer.
 text=once(text,' search.preview.content.textContent=value;',`
 const visible=value.replace(/(^|\\n)[ \\t]*\\[\\[photo(?:-search)?(?::[^\\]\\r\\n]*)?\\]?[ \\t]*$/i,'$1');
 try{renderRichReply(search.preview.content,visible);}catch{search.preview.content.textContent=visible}
 `);
 text=once(text,'#streamPreview .stream-text{white-space:pre-wrap;line-height:1.55;font-size:14px;color:inherit}',
 '#streamPreview .stream-text{white-space:normal;line-height:1.55;font-size:14px;color:inherit}#streamPreview .stream-text :is(p,ul,ol,blockquote,pre,.reply-table){margin:0 0 13px}#streamPreview .stream-text :is(h3,h4,h5,strong,a){color:var(--reply-accent)}#streamPreview .stream-text :is(h3,h4,h5){margin:18px 0 9px;line-height:1.3}#streamPreview .stream-text>:first-child{margin-top:0}#streamPreview .stream-text :is(ul,ol){padding-inline-start:1.45em}#streamPreview .stream-text pre{white-space:pre-wrap;overflow:auto}#streamPreview .stream-text .reply-table{overflow-x:auto}');
 // Browser receives no Family Guard or Dropbox tokens and cannot call cloud APIs.
 text=text.replace(/connect-src [^;]+;/,"connect-src 'self';").replace(/script-src [^;]+;/,"script-src 'self' 'unsafe-inline';").replace(/img-src [^;]+;/,"img-src 'self' data:;").replace(/media-src [^;]+;/,"media-src 'self' blob:;");
 text=text.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js[^"]*"><\/script>/,'');
 return text;
}
const page=localPage(original,csrf);
function decode(s){return String(s).replace(/&(amp|quot|lt|gt|#39);/g,(_,v)=>({amp:'&',quot:'"',lt:'<',gt:'>','#39':"'"}[v]))}
function parseGallery(html,id){
 const images=[],seen=new Set();
 for(const match of html.matchAll(/<section><h2><a href="([^"]+)" rel="noreferrer">([\s\S]*?)<\/a><\/h2><div class="grid">([\s\S]*?)<\/div><\/section>/g)){
  let source;
  try{const u=new URL(decode(match[1]));if(u.protocol!=='https:'||u.username||u.password||seen.has(u.href))continue;source=u.href}catch{continue}
  const hit=/<img src="data:(image\/(?:jpeg|png|webp|avif|gif));base64,([A-Za-z0-9+/=]+)"/.exec(match[3]);
  if(!hit)continue;
  const bytes=Buffer.from(hit[2],'base64');if(!bytes.length)continue;
  seen.add(source);
  // One representative source image in the presentation layer; original media engine unchanged.
  const label=decode(match[2]).split(' | Alternative: ').pop();
  images.push({bytes,mime:hit[1],label,source,image:'/__native/image/'+id+'/'+images.length});
 }
 return images;
}
if(selfTest){
 const test='<section><h2><a href="https://example.com/lake" rel="noreferrer">Other | Alternative: Real lake</a></h2><div class="grid"><article><img src="data:image/png;base64,YQ=="></article></div></section>';
 const result=parseGallery(test,'a'.repeat(32));
 if(result.length!==1||result[0].label!=='Real lake'||result[0].bytes.toString()!=='a')throw Error('Gallery adapter test failed');
 if(!page.includes("renderRichReply(search.preview.content,visible)")||!page.includes("connect-src 'self';")||!page.includes("question:q,assistant:")||!page.includes("const nativeLocal=true"))throw Error('Local page test failed');
 const assign=new Function('return ('+"function nativeFlowAssign(groups,media){\n const norm=v=>String(v||'').normalize('NFD').replace(/\\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();\n // Inputs are already validated public HTTPS URLs. Match exact links, not domain-only guesses.\n const urlKey=v=>String(v||'').split('#')[0].replace(/\\/$/,'');\n const pathText=v=>{try{return norm(decodeURIComponent(String(v||'').replace(/^https:\\/\\/[^/?#]+/i,'').split(/[?#]/)[0]))}catch{return ''}};\n const phrase=(whole,part)=>part.length>=3&&(' '+whole+' ').includes(' '+part+' ');\n const active=groups.map((g,i)=>({i,heading:norm(g.heading).replace(/^\\d+\\s+/,''),subjects:g.subjects.map(norm).filter(Boolean),links:new Set(g.links.map(urlKey).filter(Boolean))})).filter(g=>!/^(?:felhasznalt )?forrasok\\b|^hivatkozasok\\b|^sources\\b|^references\\b|^keptalalatok\\b/.test(g.heading));\n const assignments=[],used=new Set();\n const pick=(d,index,allowSource)=>{\n  const label=norm(d.label),path=pathText(d.source),source=urlKey(d.source);\n  const markerMatches=active.flatMap(g=>g.subjects.map((subject,j)=>({g,j,subject}))).filter(x=>phrase(label,x.subject)||phrase(path,x.subject));\n  if(markerMatches.length===1)return {group:markerMatches[0].g.i,slot:markerMatches[0].j,index};\n  if(markerMatches.length>1)return null;\n  const headingMatches=active.filter(g=>g.heading&&((phrase(label,g.heading)||phrase(path,g.heading))||(label.length>=5&&phrase(g.heading,label))));\n  if(headingMatches.length===1)return {group:headingMatches[0].i,slot:null,index};\n  if(headingMatches.length>1||!allowSource||!source)return null;\n  const sourceMatches=active.filter(g=>g.heading&&g.links.has(source));\n  if(sourceMatches.length===1)return {group:sourceMatches[0].i,slot:null,index};\n  return null;\n };\n for(const allowSource of [false,true])for(let i=0;i<media.length;i++){\n  if(used.has(i))continue;\n  const a=pick(media[i],i,allowSource);if(!a)continue;\n  if(assignments.some(x=>x.group===a.group))continue;\n  assignments.push(a);used.add(i);\n }\n return assignments;\n}"+')')();
 const groups=[{heading:'1. Bernina Express – Svájc',subjects:['Bernina Express'],links:['https://rail.example/bernina']},{heading:'2. Glacier Express',subjects:['Glacier Express'],links:['https://rail.example/glacier']},{heading:'3. Flåm Railway',subjects:[],links:['https://rail.example/flam']},{heading:'Források',subjects:[],links:['https://rail.example/other']}];
 const media=[{label:'Swiss railway',source:'https://rail.example/bernina'},{label:'Glacier Express official page',source:'https://rail.example/glacier'},{label:'Norway travel',source:'https://rail.example/flam'},{label:'Unrelated photo',source:'https://rail.example/other'}];
 const assigned=assign(groups,media);
 if(assigned.length!==3||!assigned.some(a=>a.group===0&&a.index===0)||!assigned.some(a=>a.group===1&&a.index===1&&a.slot===0)||!assigned.some(a=>a.group===2&&a.index===2)||assigned.some(a=>a.index===3))throw Error('Native Flow association test failed');
 if(assign([{heading:'A',subjects:[],links:['https://rail.example/shared']},{heading:'B',subjects:[],links:['https://rail.example/shared']}],[{label:'Unrelated',source:'https://rail.example/shared'}]).length)throw Error('Ambiguous source assignment');
 console.log('NATIVE_UI_ADAPTER_SELF_TEST_OK');
 process.exit(0);
}
if(process.platform!=='win32'||!devkit||!existsSync(join(devkit,'sho-native-media-v015.mjs'))||!existsSync(join(devkit,'packages','local','dist','index.js')))throw Error('Windows Native DevKit baseline missing');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.mp4':'video/mp4','.mp3':'audio/mpeg'};
let active=null,latest=null,origin='';
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
function allowedPublic(q){
 if(typeof q!=='string'||!q.trim()||q.length>12000)return false;
 const s=q.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 return !/\b(zsolt|monika|corky|hanna|healthhub|family guard|taj|lakcim|jelszo|titkos|bankszamla|api key|projektkulcs|szemelyes adataim|leletem|pulzusom|vernyomasom|alvasom|telefonom|otthonom|munkahelyem|felesegem|ferjem)\b|@|sk-[a-z0-9_-]{20,}/i.test(s);
}
async function body(req){
 const parts=[];let n=0;
 for await(const chunk of req){n+=chunk.length;if(n>64000)throw Error('Request too large');parts.push(chunk)}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
async function ask(req,res){
 if(req.headers.origin!==origin||req.headers['x-sho-local']!==csrf||!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,403,{error:'Helyi alkalmazás jogosultsága szükséges.'});
 if(active)return json(res,409,{error:'Már folyamatban van egy Native kérés.'});
 let q;try{q=(await body(req)).question}catch{return json(res,400,{error:'Érvénytelen kérés.'})}
 if(!allowedPublic(q))return json(res,400,{error:'Csak nyilvános, személyes adatot nem tartalmazó kérdés küldhető.'});
 if(active)return json(res,409,{error:'Már folyamatban van egy Native kérés.'});
 const started=performance.now();
 const id=randomBytes(16).toString('hex'),cwd=mkdtempSync(join(tmpdir(),'sho-native-ui-'));
 const child=fork(join(here,'worker.mjs'),[devkit],{cwd,stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
 active=child;
 let completed=false,stopped=false,answer=null,preview='',lastTextAt=0,firstPreview=null,logged=false;
 const elapsed=()=>Math.round(performance.now()-started)/1000;
 function saveTelemetry(status,error=null,metrics={}){
  if(logged)return;logged=true;
  try{const row=record({...answer?.telemetry,firstText:answer?.firstText,textSeconds:answer?.textSeconds,webCalls:answer?.webCalls,sourceCount:answer?.sourceCount,...metrics,revision:buildRevision,mode,model,status,error,bridgeTotal:elapsed(),firstPreview});console.log('NATIVE_TELEMETRY',JSON.stringify(row));}catch{console.warn('NATIVE_TELEMETRY_WRITE_FAILED')}
 }
 res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Content-Type-Options':'nosniff'});
 res.socket?.setNoDelay(true);res.flushHeaders();
 const send=event=>{if(!stopped&&!res.destroyed&&!res.writableEnded)res.write('data: '+JSON.stringify(event)+'\n\n')};
 const errors={PLAN_NOT_CONNECTED:'A helyi ChatGPT-előfizetés nincs csatlakoztatva. Használd a meglévő DevKit bejelentkezést.',SOL_NOT_AVAILABLE:'A GPT-6.2 Sol nem elérhető ezen a helyi fiókon.',MODEL_NOT_AVAILABLE:'A választott Native modell nem érhető el ezen a fiókon.'};
 const fail=code=>{if(completed||stopped)return;if(fastPrep)delete process.env.SHO_NATIVE_MODEL_CHECKED_AT;completed=true;saveTelemetry('failed',code);send({type:'final',data:{error:errors[code]||'A Native helyi kérés sikertelen. Nincs automatikus fizetős visszaváltás.'}});res.end()};
 const timeout=setTimeout(()=>{fail('TIMEOUT');child.kill()},145000);
 const heartbeat=setInterval(()=>{if(!res.destroyed&&!res.writableEnded)res.write(': heartbeat\n\n')},10000);
 res.on('close',()=>{stopped=true;if(!completed){saveTelemetry('cancelled','CANCELLED');child.kill()}});
 send({type:'progress',phase:'start',dual:false});
 child.on('message',m=>{
  if(stopped||completed)return;
  if(m?.type==='model_verified'){if(fastPrep)process.env.SHO_NATIVE_MODEL_CHECKED_AT=String(Date.now());}
  else if(m?.type==='start')send({type:'progress',phase:'lena_start'});
  else if(m?.type==='delta'&&typeof m.text==='string'){
   preview+=m.text;
   const now=Date.now();if(preview.trim()&&(firstPreview===null||now-lastTextAt>=70)){lastTextAt=now;if(firstPreview===null)firstPreview=elapsed();send({type:'preview',text:preview})}
  }else if(m?.type==='text_ready'&&typeof m.answer==='string'){
   answer=m;if(firstPreview===null&&answer.answer.trim())firstPreview=elapsed();send({type:'preview',text:answer.answer});
  }else if(m?.type==='done'&&answer){
   let gallery=[];
   if(m.mediaReady){try{gallery=parseGallery(readFileSync(join(cwd,'sho-rich-v015-preview.html'),'utf8'),id)}catch{}}
   latest={id,images:gallery};
   const media=gallery.map(({image,source,label})=>({image,source,label}));
   const metrics={...answer.telemetry,firstText:answer.firstText,textSeconds:answer.textSeconds,richSeconds:m.richSeconds,bridgeTotal:Math.round(performance.now()-started)/1000,webCalls:answer.webCalls,sourceCount:answer.sourceCount,images:media.length};
   console.log('NATIVE_TIMING',JSON.stringify(metrics));
   saveTelemetry('completed',null,{...metrics,mediaReady:m.mediaReady,mediaTail:Math.max(0,m.richSeconds-answer.textSeconds)});
   completed=true;
   send({type:'progress',phase:'complete'});
   send({type:'final',data:{ready:true,answer:answer.answer,topic:'intelligence',engine:'Native Local',model,validation:'direct',sourceCount:answer.sourceCount,webCalls:answer.webCalls,media,googleResearch:{status:'disabled'},nativeMetrics:metrics}});
   res.end();
  }else if(m?.type==='error')fail(m.code);
 });
 child.on('error',()=>fail('CHILD_ERROR'));
 child.on('close',()=>{clearTimeout(timeout);clearInterval(heartbeat);if(!completed&&!stopped)fail('CHILD_EXIT');if(active===child)active=null;try{rmSync(cwd,{recursive:true,force:true})}catch{}});
 child.send({question:q.trim()},err=>{if(err){fail('IPC_ERROR');child.kill()}});
}
const server=createServer(async(req,res)=>{
 try{
  if(req.headers.host!==new URL(origin).host||req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'Local only'});
  const p=new URL(req.url,origin).pathname;
  if(req.method==='POST'&&p==='/__native/ask'){await ask(req,res);return}
  if(req.method!=='GET')return json(res,405,{error:'Method not allowed'});
  if(p==='/__native/status')return json(res,200,{ready:true,native:true});
  if(p==='/'){res.writeHead(302,{Location:appURL});res.end();return}
  if(p===appURL){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(page);return}
  const im=/^\/__native\/image\/([a-f0-9]{32})\/(\d+)$/.exec(p);
  if(im){const row=latest?.id===im[1]?latest.images[Number(im[2])]:null;if(!row)return json(res,404,{error:'Image unavailable'});res.writeHead(200,{'Content-Type':row.mime,'Content-Length':row.bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(row.bytes);return}
  const decoded=decodeURIComponent(p);
  if(!/^\/(?:sh9|healthhub)\//.test(decoded)||decoded.split('/').some(v=>v.startsWith('.')||v.includes('\\'))||!mime[extname(decoded).toLowerCase()])return json(res,404,{error:'Not available'});
  const file=realpathSync(join(root,decoded.slice(1)));
  if(!file.startsWith(root+sep)||!statSync(file).isFile())return json(res,404,{error:'Not available'});
  res.writeHead(200,{'Content-Type':mime[extname(file).toLowerCase()],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{if(!res.headersSent)json(res,404,{error:'Not available'});else res.destroy()}
});
server.listen(0,'127.0.0.1',()=>{
 origin='http://127.0.0.1:'+server.address().port;
 const url=origin+appURL+'#z';
 console.log('ASK LENA 2 NATIVE LOCAL:',url);
 console.log('NATIVE_MODE:',mode,model,fastPrep?'FAST_PREP':'BASELINE_PREP');
 console.log('NATIVE_TELEMETRY_DIR:',telemetryDir);
 console.log('Ctrl+C: stop the local pilot and restore the SDK.');
 const child=spawn('cmd.exe',['/d','/c','start','',url],{windowsHide:true,stdio:'ignore'});child.on('error',()=>{});
});
function shutdown(){if(active)active.kill();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),2000).unref()}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
