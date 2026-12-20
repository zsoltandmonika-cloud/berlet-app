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
import {parseNativeSections,bindNativeSectionMedia} from './section-flow.mjs';
import {editorialSections,premiumCss} from './premium-presentation.mjs';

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
 // Windows Git checkouts may use CRLF. Normalize only the in-memory local page.
 text=text.replace(/\r\n/g,'\n');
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
 text=once(text,'function replyPhoto(host,kind,subject,question,topic){',"function renderNativeSections(host,sections,question,topic,media,live=false){\n let root=host.firstElementChild;\n if(!root?.classList.contains('native-flow-root')){\n  cancelReplyPhoto();host.replaceChildren();\n  root=replyNode('div');root.className='reply-support native-flow-root';host.append(root);\n }\n let sourceTarget=null;\n const existing=new Map([...root.children].map(n=>[n.dataset.nativeSectionId,n]));\n for(const section of sections){\n  let block=existing.get(section.id);existing.delete(section.id);\n  if(!block){\n   block=replyNode('section');block.className='reply-section';block.dataset.nativeSectionId=section.id;\n   const h=replyNode('h3');h.className='section-title';\n   const content=replyNode('div');content.className='section-content';\n   const body=replyNode('div');body.className='native-flow-body';\n   const pictures=replyNode('div');pictures.className='native-flow-pictures';\n   const refs=replyNode('div');refs.className='native-flow-refs';\n   content.append(body,pictures,refs);block.append(h,content);root.append(block);\n  }\n  if(section.isSource){if(!live)block.id='replySourceSection';sourceTarget=block;}\n  const h=block.firstElementChild,content=block.lastElementChild,body=content.querySelector('.native-flow-body'),pictures=content.querySelector('.native-flow-pictures'),refs=content.querySelector('.native-flow-refs');\n  if(h.dataset.title!==(section.displayTitle??section.title)){\n   h.replaceChildren();\n   const title=section.displayTitle??section.title??'';\n   const rank=/^(?:#\\s*(\\d{1,2})|\\s*(\\d{1,2})[.)])\\s*(?:[-–—]\\s*)?(.+)$/.exec(title);\n   if(rank){const n=replyNode('span',String(rank[1]||rank[2]).padStart(2,'0')+'.');n.className='native-rank';h.append(n);replyInline(h,rank[3]);}\n   else replyInline(h,title);\n   h.hidden=!title;h.dataset.title=title;\n  }\n  const markdown=section.displayBody??section.body;\n  if(body.dataset.markdown!==markdown){\n   if(pictures.parentElement===body)pictures.remove();\n   renderRichReply(body,markdown,question,topic,[]);\n   body.dataset.markdown=markdown;\n  }\n  const lead=body.firstElementChild;\n  if(lead?.tagName==='P'){if(pictures.previousElementSibling!==lead||pictures.parentElement!==body)lead.after(pictures);}\n  else if(pictures.parentElement!==content)content.insertBefore(pictures,refs);\n  const rows=section.isSource||!question||privatePhotoQuestion(question)?[]:media.filter(m=>m.sectionId===section.id);\n  const old=new Map([...pictures.children].map(n=>[n.dataset.image,n]));\n  for(const row of rows){\n   const d=normalizeMedia(row);if(!d)continue;\n   if(old.has(d.image)){old.delete(d.image);continue}\n   const figure=makeReplyFigure(d,d.label,host);figure.dataset.image=d.image;\n   const image=figure.querySelector('img');if(image){image.loading='eager';if(!pictures.children.length)image.fetchPriority='high';}\n   pictures.append(figure);\n  }\n  for(const n of old.values())n.remove();\n  const links=Array.isArray(section.references)?section.references:[];\n  const signature=JSON.stringify(links);\n  if(refs.dataset.signature!==signature){\n   refs.replaceChildren();let count=0;\n   for(const link of links){\n    try{\n     const u=new URL(link.url);if(!/^https?:$/.test(u.protocol)||u.username||u.password)continue;\n     const a=replyNode('a',link.label||u.hostname);a.href=u.href;a.title=u.href;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';\n     if(!count++)refs.append(replyNode('span','Források:'));refs.append(a);\n    }catch{}\n   }\n   refs.dataset.signature=signature;\n  }\n }\n for(const n of existing.values())n.remove();\n if(!live){\n  if(!sourceTarget){sourceTarget=root.querySelector('.native-flow-refs a')?.parentElement;if(sourceTarget)sourceTarget.id='replySourceSection';}\n  $('answerSources').hidden=!sourceTarget||!sourceTarget.querySelector('a');\n }\n}\nfunction replyPhoto(host,kind,subject,question,topic){\n if(nativeLocal)return false;");
 text=once(text,"if(other.length){host.append(replyNode('h3','Képtalálatok'));for(const d of other)host.append(makeReplyFigure(d,d.label,host))}","if(other.length){for(const d of other)host.append(makeReplyFigure(d,d.label,host))}");
 text=once(text,"renderRichReply(host,cleanReplyText(d.answer,true),plan||d.privateMode?'':q,responseTopic,d.media);sectionedReply(host,d.productOffers,d.productSubject)","if(nativeLocal&&Array.isArray(d.sections)&&d.sections.length){renderNativeSections(host,d.sections,plan||d.privateMode?'':q,responseTopic,d.media||[])}else{renderRichReply(host,cleanReplyText(d.answer,true),plan||d.privateMode?'':q,responseTopic,d.media);sectionedReply(host,d.productOffers,d.productSubject)}");
 text=once(text,'function renderLilliStamp(d){',
 "function renderLilliStamp(d){\n if(d?.engine==='Native Local'){const stamp=$('lilliStamp');stamp.hidden=false;stamp.textContent=d.media?.length?'Lilli · '+d.media.length+' forráskép':'Lilli · nincs megjeleníthető kép';if(d.validation==='partial')stamp.textContent+=' · részválasz';stamp.classList.toggle('work-warning',d.validation==='partial'||!d.media?.length);if(d.nativeMetrics){const m=d.nativeMetrics;const sec=v=>Number.isFinite(v)?v.toFixed(2)+' mp':'nem mért';stamp.title='Első szöveg: '+sec(m.firstText)+' · teljes szöveg: '+sec(m.textSeconds)+' · média: '+sec(m.richSeconds-m.textSeconds)+' · teljes: '+sec(m.bridgeTotal)+' · webhívások: '+m.webCalls;}return;}");
 text=once(text,"function renderGoogleUsage(data){",
 "function renderGoogleUsage(data){\n if(nativeLocal){$('googleSourceStamp').hidden=true;$('googleUsage').hidden=true;return;}");
 text=once(text," if(activeSearch!==search||search.controller.signal.aborted||typeof value!=='string'||!value.trim())return;"," if(activeSearch!==search||search.controller.signal.aborted||typeof value!=='string')return;");
 text=once(text,"  panel.append(asked,title,label,content);\n  search.preview={panel,content,wasHidden:latest.hidden,scroll:latest.scrollTop};","  const heading=document.createElement('div');heading.className='reply-heading native-live-heading';\n  const meta=document.createElement('div');meta.className='reply-meta';\n  const lilli=document.createElement('span');lilli.className='native-live-lilli';lilli.textContent='Lilli · folyamatban';\n  const timer=document.createElement('span');timer.className='native-live-timer';timer.textContent=formatSearchElapsed(performance.now()-search.startedAt);\n  meta.append(lilli,timer);heading.append(title,meta);\n  label.textContent=value.trim()?'A válasz készül':'Kutatás folyamatban';\n  panel.append(asked,heading,label,content);\n  search.preview={panel,content,lilli,timer,label,wasHidden:latest.hidden,scroll:latest.scrollTop};");
 text=once(text,"  clearTimeout(search.notice);msg('Léna írja a választ…');syncAnswerView();latest.scrollTop=0;","  if(value.trim()){clearTimeout(search.notice);msg('Léna írja a választ…');}syncAnswerView();latest.scrollTop=0;");
 text=once(text," const stick=latest.scrollHeight-latest.scrollTop-latest.clientHeight<48;\n search.preview.content.textContent=value;"," const stick=latest.scrollHeight-latest.scrollTop-latest.clientHeight<48;\n search.preview.lilli.textContent=media.length?'Lilli · '+media.length+' forráskép':'Lilli · folyamatban';\n search.preview.label.textContent=value.trim()?'A válasz készül':'Kutatás folyamatban';\n if(value.trim())clearTimeout(search.notice);\n search.preview.content.textContent=value;");
 text=once(text,"  label.textContent=formatSearchElapsed(performance.now()-search.startedAt);","  label.textContent=formatSearchElapsed(performance.now()-search.startedAt);if(search.preview?.timer)search.preview.timer.textContent=label.textContent;");
 text=once(text," msg('Léna elemzi a kérdésedet…');\n const r=await request('/ask'"," msg('Léna elemzi a kérdésedet…');\n showStreamPreview(search,q,'',[],[]);\n const r=await request('/ask'");
 text=once(text," p.panel.remove();latest.classList.remove('lena-streaming');latest.hidden=p.wasHidden;"," if(committing){search.finalScroll=latest.scrollTop;const root=p.content.firstElementChild;if(root?.classList.contains('native-flow-root')&&root.children.length)$('replyBody').replaceChildren(root);}\n p.panel.remove();latest.classList.remove('lena-streaming');latest.hidden=p.wasHidden;");
 text=once(text,"endStreamPreview(search);if(search.work?.lena>0&&!search.controller.signal.aborted)","endStreamPreview(search);if(!search.partial&&search.work?.lena>0&&!search.controller.signal.aborted)");
 text=once(text,"},155000);","},295000);");
 text=once(text," endStreamPreview(search,true);\n if(turns.length)"," search.partial=d.validation==='partial';\n endStreamPreview(search,true);\n if(turns.length)");
 text=once(text,"if(intro)$('answerSources').hidden=true;$('latest').scrollTop=0;","if(intro)$('answerSources').hidden=true;if(search.partial){const note=replyNode('div','Részválasz · '+(d.error||'A keresés megszakadt. Az elkészült tartalom megmaradt.'));note.className='native-incomplete-note';host.prepend(note);}else host.querySelector('.native-incomplete-note')?.remove();$('latest').scrollTop=search.finalScroll??0;");
 text=once(text,"$('speak').hidden=!window.speechSynthesis;draft.value='';refresh();showReply();recordSearchElapsed(search,!intro);if(d.answer&&d.validation!=='partial')renderWorkProgress(search,{phase:'complete'});answerCue();msg(edited?'Az átadást korábban szerkesztetted. A friss választ kézzel adhatod hozzá.':'');","$('speak').hidden=!window.speechSynthesis;if(!search.partial)draft.value='';refresh();showReply();recordSearchElapsed(search,!intro);if(!search.partial){if(d.answer)renderWorkProgress(search,{phase:'complete'});answerCue();}msg(search.partial?'A keresés nem fejeződött be. Az elkészült rész megmaradt, a kérdés újraindítható.':edited?'Az átadást korábban szerkesztetted. A friss választ kézzel adhatod hozzá.':'');");
 // Native-only progressive preview, using the existing safe Markdown renderer.
 text=once(text,"function showStreamPreview(search,question,value){","function showStreamPreview(search,question,value,sections=[],media=[]){");
 text=once(text,"    if(event.type==='preview'&&typeof event.text==='string')showStreamPreview(search,question,event.text);","    if(event.type==='preview'&&typeof event.text==='string')showStreamPreview(search,question,event.text,event.sections||[],event.media||[]);");
 text=once(text,' search.preview.content.textContent=value;',`
 const visible=sections.length?sections:(${editorialSections.toString()})((${parseNativeSections.toString()})(value,true));
 try{renderNativeSections(search.preview.content,visible,question,'intelligence',media,true);}catch{search.preview.content.textContent=visible.map(s=>[s.displayTitle??s.title,s.displayBody??s.body].filter(Boolean).join('\\n')).join('\\n\\n')}
 `);
 text=once(text,'#streamPreview .stream-text{white-space:pre-wrap;line-height:1.55;font-size:14px;color:inherit}',
 '#streamPreview .stream-text{white-space:normal;line-height:1.55;font-size:14px;color:inherit}#streamPreview .stream-text :is(p,ul,ol,blockquote,pre,.reply-table){margin:0 0 13px}#streamPreview .stream-text :is(h3,h4,h5,strong,a){color:var(--reply-accent)}#streamPreview .stream-text :is(h3,h4,h5){margin:18px 0 9px;line-height:1.3}#streamPreview .stream-text>:first-child{margin-top:0}#streamPreview .stream-text :is(ul,ol){padding-inline-start:1.45em}#streamPreview .stream-text pre{white-space:pre-wrap;overflow:auto}#streamPreview .stream-text .reply-table{overflow-x:auto}');
 // Mirror only existing answer card/image CSS for the live preview, not the production page.
 text=once(text,'#streamPreview{min-width:0;overflow-wrap:anywhere}',"#streamPreview{min-width:0;overflow-wrap:anywhere}\n#streamPreview .native-flow-root .reply-photo{margin:0 0 15px;border:1px solid var(--reply-line);border-radius:15px;overflow:hidden;background:var(--reply-surface)}\n#streamPreview .native-flow-root .reply-photo img{display:block;width:100%;height:auto;max-height:48dvh;object-fit:contain;background:#0002;transition:none}\n#streamPreview .native-flow-root .reply-photo figcaption{padding:9px 12px;color:var(--reply-accent);font-size:12px;line-height:1.45}\n#streamPreview .native-flow-root .reply-photo figcaption strong{display:block;font-size:14px;margin-bottom:3px}\n#streamPreview .native-flow-root .reply-photo figcaption a{font-size:11px}\n#streamPreview .native-flow-root .reply-photo img{background:#ffffff80}\n#streamPreview .native-flow-root section.reply-section{margin:0;padding:15px 3px;border:0;border-top:1px solid var(--reply-line);border-radius:0;background:transparent;overflow:visible}\n#streamPreview .native-flow-root section.reply-section:nth-child(even){background:var(--reply-surface)}\n#streamPreview .native-flow-root section.reply-section>.section-title{font-size:1.08em;font-weight:700;margin:0 0 10px;padding:0;color:var(--reply-accent)}\n#streamPreview .native-flow-root section.reply-section>.section-content{padding:0;min-width:0}\n#streamPreview .native-flow-root section.reply-section:last-child{padding-bottom:0}\n#streamPreview .native-flow-root section.reply-section{margin:0 0 12px;padding:12px;border:1px solid var(--reply-line);border-radius:13px;background:var(--reply-surface);overflow-wrap:anywhere}\n#streamPreview .native-flow-root section.reply-section>.section-title{border-inline-start:3px solid var(--reply-accent);padding:3px 0 3px 9px;margin:0 0 12px;font-size:1.04em}\n#streamPreview .native-flow-root .reply-photo{margin:10px 0;border-radius:12px}\n#streamPreview .native-flow-root .reply-photo img{width:100%;height:auto;max-height:42dvh;object-fit:contain}\n#streamPreview .native-flow-root section.reply-section:last-child{padding-bottom:12px}\n#streamPreview .native-flow-pictures:empty{display:none}");
 // Golden Standard presentation only: same mobile-first styles during stream and final.
 text=once(text,'navigator.vibrate?.(26)','navigator.vibrate?.([32,65,48])');
 text=once(text,'[[659.255,0,.065],[987.767,.135,.049]]','[[523.251,0,.055],[783.991,.105,.065],[1046.502,.23,.043]]');
 text=text.replace(/<\/style>(?![\s\S]*<\/style>)/,()=>premiumCss+'\n'+"\n#latest .native-live-heading{align-items:flex-start;gap:8px;margin:0 0 7px}\n#latest .native-live-heading .stream-heading{margin:0;color:var(--reply-accent);font-weight:650}\n#latest .native-live-lilli{font-size:11px;color:#21683f;font-weight:650;text-align:right}\n#latest .native-live-timer{font-size:10px;font-variant-numeric:tabular-nums;color:var(--reply-accent);font-weight:550;white-space:nowrap}\n#latest .native-incomplete-note{font-size:12px;line-height:1.45;color:var(--reply-accent);border-inline-start:3px solid #95622b;padding:8px 10px;margin-bottom:12px}\n"+'\n</style>');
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
function nativePartialData(raw,liveRows,citationRows,error,model){
 const sections=parseNativeSections(raw,true);
 if(!sections.some(x=>x.title?.trim()||x.body?.trim()))return null;
 const {bound}=bindNativeSectionMedia(sections,liveRows);
 const media=bound.filter(x=>x.matchMethod==='explicit').map(({image,source,label,sectionId})=>({image,source,label,sectionId}));
 const answer=sections.map(x=>x.markdown).join('\n\n');
 if(!answer.trim())return null;
 return {ready:true,answer,sections:editorialSections(sections,citationRows),topic:'intelligence',engine:'Native Local',model,validation:'partial',error,media,googleResearch:{status:'disabled'}};
}
if(selfTest){
 const lf=original.replace(/\r\n/g,'\n');
 if(localPage(lf,csrf)!==localPage(lf.replace(/\n/g,'\r\n'),csrf))throw Error('Windows CRLF adapter parity failed');
 const test='<section><h2><a href="https://example.com/lake" rel="noreferrer">Other | Alternative: Real lake</a></h2><div class="grid"><article><img src="data:image/png;base64,YQ=="></article></div></section>';
 const result=parseGallery(test,'a'.repeat(32));
 if(result.length!==1||result[0].label!=='Real lake'||result[0].bytes.toString()!=='a')throw Error('Gallery adapter test failed');
 if(!page.includes("renderNativeSections(search.preview.content,visible")||!page.includes("connect-src 'self';")||!page.includes("question:q,assistant:")||!page.includes("const nativeLocal=true"))throw Error('Local page test failed');
 const fixture='[[section:s1]]\n## #1 Bernina Express\nTartalom.\n[[photo-search:Bernina Express]]\n[[section-image:s1|https://rail.example/bernina]]\n[[section:s2]]\n## Glacier Express\nTartalom.\n[[section-image:s2|https://rail.example/glacier]]\n[[section:s3]]\n## Források\n- [F1](https://rail.example/other)';
 const sections=parseNativeSections(fixture);
 const media=[{label:'Generic title',source:'https://rail.example/bernina'},{label:'Generic second title',source:'https://rail.example/glacier'},{label:'Another photo',source:'https://rail.example/bernina'},{label:'Unknown',source:'https://rail.example/other'}];
 const {bound,unbound}=bindNativeSectionMedia(sections,media);
 if(sections.length!==3||sections[0].id!=='s1'||bound.length!==3||bound.filter(x=>x.sectionId==='s1').length!==2||unbound.length!==1)throw Error('Section binding failed');
 if(parseNativeSections('First sentence.\n[[section:s',true).map(x=>x.markdown).join('').includes('[['))throw Error('Partial marker leak');
 if(parseNativeSections('Simple answer.')[0]?.body!=='Simple answer.')throw Error('Simple answer failed');
 if(!page.includes('renderNativeSections(host,d.sections')||!page.includes('parseNativeSections')||!page.includes('event.sections||[],event.media||[]'))throw Error('Section adapter missing');
 const partial=nativePartialData(fixture,media,[],'Teszt megszakítás','astra');
 if(partial?.validation!=='partial'||!partial.answer||partial.error!=='Teszt megszakítás'||!partial.sections.length||nativePartialData('[[section:s',[],[],'error','astra'))throw Error('Native partial preservation test failed');
 if(!page.includes('native-live-timer')||!page.includes('if(!search.partial)')||!page.includes('295000'))throw Error('Live header/recovery adapter missing');
 console.log('NATIVE_UI_ADAPTER_SELF_TEST_OK');
 process.exit(0);
}
if(process.platform!=='win32'||!devkit||!existsSync(join(devkit,'sho-native-media-v015.mjs'))||!existsSync(join(devkit,'packages','local','dist','index.js')))throw Error('Windows Native DevKit baseline missing');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.mp4':'video/mp4','.mp3':'audio/mpeg'};
let active=null,latest=null,inflightMedia=null,origin='';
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
 const liveRows=[];inflightMedia={id,images:liveRows};
 let completed=false,stopped=false,answer=null,preview='',lastTextAt=0,firstPreview=null,firstLiveImage=null,logged=false;
 const elapsed=()=>Math.round(performance.now()-started)/1000;
 function saveTelemetry(status,error=null,metrics={}){
  if(logged)return;logged=true;
  try{const row=record({...answer?.telemetry,firstText:answer?.firstText,textSeconds:answer?.textSeconds,webCalls:answer?.webCalls,sourceCount:answer?.sourceCount,...metrics,revision:buildRevision,mode,model,status,error,bridgeTotal:elapsed(),firstPreview});console.log('NATIVE_TELEMETRY',JSON.stringify(row));}catch{console.warn('NATIVE_TELEMETRY_WRITE_FAILED')}
 }
 res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Content-Type-Options':'nosniff'});
 res.socket?.setNoDelay(true);res.flushHeaders();
 const send=event=>{if(!stopped&&!res.destroyed&&!res.writableEnded)res.write('data: '+JSON.stringify(event)+'\n\n')};
 const publishPreview=()=>{
  const sections=parseNativeSections(answer?.answer||preview,true);
  if(!sections.length)return;
  const visible=sections.map(x=>x.markdown).join('\n\n');
  if(!visible.trim())return;
  const {bound}=bindNativeSectionMedia(sections,liveRows);
  const media=bound.filter(x=>x.matchMethod==='explicit').map(({image,source,label,sectionId})=>({image,source,label,sectionId}));
  if(firstPreview===null)firstPreview=elapsed();
  if(media.length&&firstLiveImage===null){firstLiveImage=elapsed();console.log('NATIVE_FIRST_LIVE_IMAGE_SECONDS',firstLiveImage);}
  send({type:'preview',text:visible,sections:editorialSections(sections,answer?.citationRows||[]),media});
 };
 const errors={PLAN_NOT_CONNECTED:'A helyi ChatGPT-előfizetés nincs csatlakoztatva. Használd a meglévő DevKit bejelentkezést.',SOL_NOT_AVAILABLE:'A GPT-6.2 Sol nem elérhető ezen a helyi fiókon.',MODEL_NOT_AVAILABLE:'A választott Native modell nem érhető el ezen a fiókon.'};
 const fail=(code,diagnostics={})=>{
  if(completed||stopped)return;
  if(fastPrep)delete process.env.SHO_NATIVE_MODEL_CHECKED_AT;
  completed=true;
  const error=code==='TIMEOUT'?'A keresés elérte az időhatárt.':errors[code]||'A keresés megszakadt.';
  const partial=nativePartialData(answer?.answer||preview,liveRows,answer?.citationRows||diagnostics.citationRows||[],error,model);
  if(partial)latest={id,images:liveRows};
  saveTelemetry('failed',code,{...diagnostics.telemetry,firstText:answer?.firstText??diagnostics.firstText,sourceCount:answer?.sourceCount??diagnostics.sourceCount,webCalls:answer?.webCalls??diagnostics.webCalls,images:partial?.media.length});
  send({type:'final',data:partial||{error}});res.end();
 };
 const timeout=setTimeout(()=>{fail('TIMEOUT');child.kill()},280000);
 const heartbeat=setInterval(()=>{if(!res.destroyed&&!res.writableEnded)res.write(': heartbeat\n\n')},10000);
 res.on('close',()=>{stopped=true;if(!completed){saveTelemetry('cancelled','CANCELLED');child.kill()}});
 send({type:'progress',phase:'start',dual:false});
 child.on('message',m=>{
  if(stopped||completed)return;
  if(m?.type==='model_verified'){if(fastPrep)process.env.SHO_NATIVE_MODEL_CHECKED_AT=String(Date.now());}
  else if(m?.type==='media_observer')console.log('NATIVE_MEDIA_OBSERVER',m.enabled?'ENABLED':'FALLBACK');
  else if(m?.type==='media_ready'){
   if(!/^sho-live-\d+\.bin$/.test(m.filename||'')||!/^image\/(jpeg|png|webp|avif|gif)$/.test(m.mime||'')||liveRows.some(x=>x.source===m.source))return;
   try{const source=new URL(m.source);if(source.protocol!=='https:'||source.username||source.password)return;const bytes=readFileSync(join(cwd,m.filename));if(!bytes.length)return;liveRows.push({bytes,mime:m.mime,source:source.href,label:String(m.label||source.hostname),image:'/__native/image/'+id+'/'+liveRows.length});publishPreview();}catch{}
  }
  else if(m?.type==='start')send({type:'progress',phase:'lena_start'});
  else if(m?.type==='delta'&&typeof m.text==='string'){
   preview+=m.text;
   const now=Date.now();if(preview.trim()&&(firstPreview===null||now-lastTextAt>=70)){lastTextAt=now;publishPreview()}
  }else if(m?.type==='text_ready'&&typeof m.answer==='string'){
   answer=m;publishPreview();
  }else if(m?.type==='done'&&answer){
   let gallery=[];
   if(m.mediaReady){try{gallery=parseGallery(readFileSync(join(cwd,'sho-rich-v015-preview.html'),'utf8'),id)}catch{}}
   const allRows=[...liveRows];
   gallery=gallery.map(row=>{const old=allRows.find(x=>x.source===row.source&&x.bytes.equals(row.bytes));if(old)return {...row,image:old.image};const next={...row,image:'/__native/image/'+id+'/'+allRows.length};allRows.push(next);return next;});
   latest={id,images:allRows};
   const sections=parseNativeSections(answer.answer);
   const {bound,unbound}=bindNativeSectionMedia(sections,gallery);
   const media=bound.map(({image,source,label,sectionId})=>({image,source,label,sectionId}));
   const cleanAnswer=sections.map(x=>x.markdown).join('\n\n');
   console.log('NATIVE_SECTION_FLOW',JSON.stringify({sections:sections.length,assigned:bound.length,unassigned:unbound.length,firstLiveImage}));
   const metrics={...answer.telemetry,firstText:answer.firstText,textSeconds:answer.textSeconds,richSeconds:m.richSeconds,bridgeTotal:Math.round(performance.now()-started)/1000,webCalls:answer.webCalls,sourceCount:answer.sourceCount,images:media.length};
   console.log('NATIVE_TIMING',JSON.stringify(metrics));
   saveTelemetry('completed',null,{...metrics,mediaReady:m.mediaReady,mediaTail:Math.max(0,m.richSeconds-answer.textSeconds)});
   completed=true;
   send({type:'progress',phase:'complete'});
   send({type:'final',data:{ready:true,answer:cleanAnswer||answer.answer,sections:editorialSections(sections,answer.citationRows||[]),topic:'intelligence',engine:'Native Local',model,validation:'direct',sourceCount:answer.sourceCount,webCalls:answer.webCalls,media,googleResearch:{status:'disabled'},nativeMetrics:metrics}});
   res.end();
  }else if(m?.type==='error')fail(m.code,m);
 });
 child.on('error',()=>fail('CHILD_ERROR'));
 child.on('close',()=>{clearTimeout(timeout);clearInterval(heartbeat);if(!completed&&!stopped)fail('CHILD_EXIT');if(active===child)active=null;if(inflightMedia?.id===id)inflightMedia=null;try{rmSync(cwd,{recursive:true,force:true})}catch{}});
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
  if(im){const batch=latest?.id===im[1]?latest:inflightMedia?.id===im[1]?inflightMedia:null;const row=batch?.images[Number(im[2])];if(!row)return json(res,404,{error:'Image unavailable'});res.writeHead(200,{'Content-Type':row.mime,'Content-Length':row.bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(row.bytes);return}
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
