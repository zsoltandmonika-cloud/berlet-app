// Email HTML is untrusted. Parse only in an inert template, rebuild an
// allowlisted subset, and render in a sandboxed opaque-origin iframe.
// Remote HTTPS images are ON by default on explicit message open.
const tags=new Set('p div span br hr h1 h2 h3 h4 h5 h6 strong b em i u s del strike small big sub sup blockquote pre code ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col center font'.split(' '));
const drop=new Set('script style head title meta link base iframe frame frameset object embed applet form input button select textarea option video audio source track canvas svg math template noscript'.split(' '));
const voids=new Set(['br','hr','col']);
const styles=new Set('color background-color font-family font-size font-weight font-style line-height text-align text-decoration vertical-align white-space border border-top border-right border-bottom border-left border-color border-width border-style border-radius padding padding-top padding-right padding-bottom padding-left margin margin-top margin-right margin-bottom margin-left width max-width min-width height max-height'.split(' '));
const esc=x=>String(x).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
// Only explicit HTTPS URLs. Never preserve sender-supplied link attributes.
export function safeMailLink(raw){
 if(typeof raw!=='string'||raw.length>8192||!/^https:\/\//i.test(raw)||/[\u0000-\u0020\u007f]/u.test(raw))return null;
 try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname&&!u.username&&!u.password&&u.href.length<=8192?u.href:null}catch{return null}
}
function mailTextParts(text){
 const parts=[];let offset=0;
 for(const m of text.matchAll(/https:\/\/[^\s<>"'`]+/giu)){
  let raw=m[0].replace(/[.,;:!?]+$/u,'');
  for(const [left,right] of [['(',')'],['[',']'],['{','}']]){
   const open=raw.split(left).length-1,close=raw.split(right).length-1;
   let extra=Math.max(0,close-open);while(extra&&raw.endsWith(right)){raw=raw.slice(0,-1);extra--}
  }
  const url=safeMailLink(raw);if(!url)continue;
  if(m.index>offset)parts.push({text:text.slice(offset,m.index)});
  parts.push({text:raw,url});offset=m.index+raw.length;
 }
 if(offset<text.length)parts.push({text:text.slice(offset)});
 return parts;
}
function anchorAttrs(url){
 return ' href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" title="'+esc(url)+'"';
}
export function createPlainMailBody(text,{doc=document}={}){
 const pre=doc.createElement('pre');pre.className='co-mail-body';
 for(const part of mailTextParts(String(text??''))){
  if(!part.url){pre.append(doc.createTextNode(part.text));continue}
  const a=doc.createElement('a');a.textContent=part.text;a.href=part.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.title=part.url;a.className='co-mail-link';pre.append(a);
 }
 return pre;
}
function safeStyle(raw){
 if(!raw||raw.length>2000)return '';
 return raw.split(';').map(x=>{
  const i=x.indexOf(':');if(i<1)return '';
  const k=x.slice(0,i).trim().toLowerCase(),v=x.slice(i+1).trim();
  return styles.has(k)&&v.length<=120&&/^[a-zA-Z0-9 #%.,'"_-]+$/.test(v)&&!/\b(?:expression|url|var|attr|javascript|behavior)\b/i.test(v)?k+':'+v:'';
 }).filter(Boolean).join(';');
}
function imageSource(raw){
 if(typeof raw!=='string'||raw.length>200000)return null;
 if(/^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(raw))return raw;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443')return null;
  const h=u.hostname.toLowerCase().replace(/\.$/,'');
  // Block literal IPs, loopback and obvious local/internal names.
  // Browser/network policies still apply to DNS and redirects.
  if(!h.includes('.')||/^[\d.]+$/.test(h)||h.includes(':')||/(?:^|\.)(?:localhost|local|internal|lan|home|test)$/.test(h)||h==='zsoltandmonika-cloud.github.io'||h==='sho-connect-one.duckdns.org'||h.endsWith('.supabase.co'))return null;
  return u.href;
 }catch{return null}
}
function numberAttr(el,k,min,max){
 const v=el.getAttribute(k);return v!==null&&/^\d{1,4}$/.test(v)&&Number(v)>=min&&Number(v)<=max?' '+k+'="'+v+'"':'';
}
export function buildMailDocument(html,{images=true,doc=document}={}){
 if(typeof html!=='string'||html.length>200000)throw Error('invalid_message_response');
 const t=doc.createElement('template');t.innerHTML=html;
 let count=0,imagesShown=0,imagesUnavailable=0;const links=[];const seen=new Set();
 function remember(url,label){
  if(url&&!seen.has(url)&&links.length<100){seen.add(url);links.push({url,label:(label.trim()||'Hivatkozás').slice(0,160)})}
 }
 function render(n,depth=0,insideAnchor=false){
  if(++count>15000||depth>80)return '';
  if(n.nodeType===3){
   const text=n.nodeValue??'';
   return insideAnchor?esc(text):mailTextParts(text).map(part=>{
    if(!part.url)return esc(part.text);
    remember(part.url,part.text);return '<a class="mail-link"'+anchorAttrs(part.url)+'>'+esc(part.text)+'</a>';
   }).join('');
  }
  if(n.nodeType!==1||n.namespaceURI!=='http://www.w3.org/1999/xhtml')return '';
  const k=n.localName.toLowerCase();
  if(drop.has(k))return '';
  if(k==='img'){
   const src=images?imageSource(n.getAttribute('src')):null;
   const alt=(n.getAttribute('alt')||'').slice(0,512);
   if(!src){imagesUnavailable++;return '<span class="unavailable">'+esc(alt||'[Kép nem elérhető]')+'</span>'}
   imagesShown++;
   return '<img src="'+esc(src)+'" alt="'+esc(alt)+'" referrerpolicy="no-referrer" loading="eager"'+numberAttr(n,'width',1,2000)+numberAttr(n,'height',1,2000)+'>';
  }
  const children=()=>Array.from(n.childNodes,x=>render(x,depth+1,insideAnchor||k==='a')).join('');
  // Keep the frame opaque and script-free. Rebuild only explicit HTTPS anchors.
  if(k==='a'){
   const url=safeMailLink((n.getAttribute('href')||'').trim());
   if(!url||insideAnchor)return '<span>'+children()+'</span>';
   remember(url,n.textContent||'');
   const style=safeStyle(n.getAttribute('style'));
   return '<a class="mail-link"'+anchorAttrs(url)+(style?' style="'+esc(style)+'"':'')+'>'+children()+'</a>';
  }
  if(!tags.has(k))return children();
  const style=safeStyle(n.getAttribute('style'));
  let attrs=style?' style="'+esc(style)+'"':'';
  if(k==='td'||k==='th')attrs+=numberAttr(n,'colspan',1,50)+numberAttr(n,'rowspan',1,50);
  if(k==='table'||k==='td'||k==='th'||k==='col')attrs+=numberAttr(n,'width',1,2000);
  return '<'+k+attrs+'>'+(!voids.has(k)?children()+'</'+k+'>':'');
 }
 const body=Array.from(t.content.childNodes,n=>render(n)).join('');
 const csp="default-src 'none'; img-src "+(images?"https: data:":"'none'")+"; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; connect-src 'none'";
 let fitCss="html{background:#fff;color:#222;min-width:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}\nbody{box-sizing:border-box;margin:0;padding:8px;font:15px/1.45 Arial,sans-serif;overflow-wrap:break-word;word-break:normal}\nimg{max-width:100%;height:auto}\ntable{max-width:100%;table-layout:auto}\npre{white-space:pre-wrap;overflow-wrap:break-word}\n.mail-link{color:#2358aa;text-decoration:underline;overflow-wrap:anywhere;cursor:pointer}.unavailable{color:#666;font-size:.9em}\n";
 fitCss+="\n@media(max-width:1200px){body{overflow-wrap:anywhere}body *{box-sizing:border-box;min-width:0!important;max-width:100%!important;overflow-wrap:anywhere!important}table{width:100%!important;table-layout:auto!important}td,th,col{width:auto!important}div[style],p[style],span[style]{width:auto!important}td,th{white-space:normal!important;padding-left:clamp(0px,1vw,8px)!important;padding-right:clamp(0px,1vw,8px)!important}pre{white-space:pre-wrap!important}img{max-width:min(100%,calc(100vw - 32px))!important;height:auto!important}}\n";
 const docHtml='<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+esc(csp)+'"><style>'+fitCss+'</style></head><body>'+body+'</body></html>';
 return {html:docHtml,imagesShown,imagesUnavailable,links};
}
export function createMailFrame(html,options={}){
 const doc=options.doc??document;
 const result=buildMailDocument(html,{...options,doc});
 const frame=doc.createElement('iframe');
 frame.className='co-mail-frame';frame.title='Formázott levéltartalom';frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');frame.referrerPolicy='no-referrer';
 frame.setAttribute('credentialless','');frame.srcdoc=result.html;
 return {frame,imagesShown:result.imagesShown,imagesUnavailable:result.imagesUnavailable,links:result.links};
}
