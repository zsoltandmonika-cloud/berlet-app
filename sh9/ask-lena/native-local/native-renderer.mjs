// Shared Golden Standard renderer from verified Native Local RC 459d112.
// Transport-independent: no networking, credentials, timers, or provider selection.
// Host supplies the existing safe Markdown/media primitives and UI lookup.
export function createNativeRenderer({replyNode,replyInline,renderRichReply,makeReplyFigure,normalizeMedia,cancelReplyPhoto,privatePhotoQuestion,$}){
function renderNativeSections(host,sections,question,topic,media,live=false){
 let root=host.firstElementChild;
 if(!root?.classList.contains('native-flow-root')){
  cancelReplyPhoto();host.replaceChildren();
  root=replyNode('div');root.className='reply-support native-flow-root';host.append(root);
 }
 let sourceTarget=null;
 const existing=new Map([...root.children].map(n=>[n.dataset.nativeSectionId,n]));
 for(const section of sections){
  let block=existing.get(section.id);existing.delete(section.id);
  if(!block){
   block=replyNode('section');block.className='reply-section';block.dataset.nativeSectionId=section.id;
   const h=replyNode('h3');h.className='section-title';
   const content=replyNode('div');content.className='section-content';
   const body=replyNode('div');body.className='native-flow-body';
   const pictures=replyNode('div');pictures.className='native-flow-pictures';
   const refs=replyNode('div');refs.className='native-flow-refs';
   content.append(body,pictures,refs);block.append(h,content);root.append(block);
  }
  if(section.isSource){if(!live)block.id='replySourceSection';sourceTarget=block;}
  const h=block.firstElementChild,content=block.lastElementChild,body=content.querySelector('.native-flow-body'),pictures=content.querySelector('.native-flow-pictures'),refs=content.querySelector('.native-flow-refs');
  if(h.dataset.title!==(section.displayTitle??section.title)){
   h.replaceChildren();
   const title=section.displayTitle??section.title??'';
   const rank=/^(?:#\s*(\d{1,2})|\s*(\d{1,2})[.)])\s*(?:[-–—]\s*)?(.+)$/.exec(title);
   if(rank){const n=replyNode('span',String(rank[1]||rank[2]).padStart(2,'0')+'.');n.className='native-rank';h.append(n);replyInline(h,rank[3]);}
   else replyInline(h,title);
   h.hidden=!title;h.dataset.title=title;
  }
  const markdown=section.displayBody??section.body;
  if(body.dataset.markdown!==markdown){
   if(pictures.parentElement===body)pictures.remove();
   renderRichReply(body,markdown,question,topic,[]);
   body.dataset.markdown=markdown;
  }
  const lead=body.firstElementChild;
  if(lead?.tagName==='P'){if(pictures.previousElementSibling!==lead||pictures.parentElement!==body)lead.after(pictures);}
  else if(pictures.parentElement!==content)content.insertBefore(pictures,refs);
  const rows=section.isSource||!question||privatePhotoQuestion(question)?[]:media.filter(m=>m.sectionId===section.id);
  const old=new Map([...pictures.children].map(n=>[n.dataset.image,n]));
  for(const row of rows){
   const d=normalizeMedia(row);if(!d)continue;
   if(old.has(d.image)){old.delete(d.image);continue}
   const figure=makeReplyFigure(d,d.label,host);figure.dataset.image=d.image;
   const image=figure.querySelector('img');if(image){image.loading='eager';if(!pictures.children.length)image.fetchPriority='high';}
   pictures.append(figure);
  }
  for(const n of old.values())n.remove();
  const links=Array.isArray(section.references)?section.references:[];
  const signature=JSON.stringify(links);
  if(refs.dataset.signature!==signature){
   refs.replaceChildren();let count=0;
   for(const link of links){
    try{
     const u=new URL(link.url);if(!/^https?:$/.test(u.protocol)||u.username||u.password)continue;
     const a=replyNode('a',link.label||u.hostname);a.href=u.href;a.title=u.href;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
     if(!count++)refs.append(replyNode('span','Források:'));refs.append(a);
    }catch{}
   }
   refs.dataset.signature=signature;
  }
 }
 for(const n of existing.values())n.remove();
 if(!live){
  if(!sourceTarget){sourceTarget=root.querySelector('.native-flow-refs a')?.parentElement;if(sourceTarget)sourceTarget.id='replySourceSection';}
  $('answerSources').hidden=!sourceTarget||!sourceTarget.querySelector('a');
 }
}
 return renderNativeSections;
}
// Legacy in-memory local page adapter can reuse the identical function body.
export const nativeRendererSource="function renderNativeSections(host,sections,question,topic,media,live=false){\n let root=host.firstElementChild;\n if(!root?.classList.contains('native-flow-root')){\n  cancelReplyPhoto();host.replaceChildren();\n  root=replyNode('div');root.className='reply-support native-flow-root';host.append(root);\n }\n let sourceTarget=null;\n const existing=new Map([...root.children].map(n=>[n.dataset.nativeSectionId,n]));\n for(const section of sections){\n  let block=existing.get(section.id);existing.delete(section.id);\n  if(!block){\n   block=replyNode('section');block.className='reply-section';block.dataset.nativeSectionId=section.id;\n   const h=replyNode('h3');h.className='section-title';\n   const content=replyNode('div');content.className='section-content';\n   const body=replyNode('div');body.className='native-flow-body';\n   const pictures=replyNode('div');pictures.className='native-flow-pictures';\n   const refs=replyNode('div');refs.className='native-flow-refs';\n   content.append(body,pictures,refs);block.append(h,content);root.append(block);\n  }\n  if(section.isSource){if(!live)block.id='replySourceSection';sourceTarget=block;}\n  const h=block.firstElementChild,content=block.lastElementChild,body=content.querySelector('.native-flow-body'),pictures=content.querySelector('.native-flow-pictures'),refs=content.querySelector('.native-flow-refs');\n  if(h.dataset.title!==(section.displayTitle??section.title)){\n   h.replaceChildren();\n   const title=section.displayTitle??section.title??'';\n   const rank=/^(?:#\\s*(\\d{1,2})|\\s*(\\d{1,2})[.)])\\s*(?:[-–—]\\s*)?(.+)$/.exec(title);\n   if(rank){const n=replyNode('span',String(rank[1]||rank[2]).padStart(2,'0')+'.');n.className='native-rank';h.append(n);replyInline(h,rank[3]);}\n   else replyInline(h,title);\n   h.hidden=!title;h.dataset.title=title;\n  }\n  const markdown=section.displayBody??section.body;\n  if(body.dataset.markdown!==markdown){\n   if(pictures.parentElement===body)pictures.remove();\n   renderRichReply(body,markdown,question,topic,[]);\n   body.dataset.markdown=markdown;\n  }\n  const lead=body.firstElementChild;\n  if(lead?.tagName==='P'){if(pictures.previousElementSibling!==lead||pictures.parentElement!==body)lead.after(pictures);}\n  else if(pictures.parentElement!==content)content.insertBefore(pictures,refs);\n  const rows=section.isSource||!question||privatePhotoQuestion(question)?[]:media.filter(m=>m.sectionId===section.id);\n  const old=new Map([...pictures.children].map(n=>[n.dataset.image,n]));\n  for(const row of rows){\n   const d=normalizeMedia(row);if(!d)continue;\n   if(old.has(d.image)){old.delete(d.image);continue}\n   const figure=makeReplyFigure(d,d.label,host);figure.dataset.image=d.image;\n   const image=figure.querySelector('img');if(image){image.loading='eager';if(!pictures.children.length)image.fetchPriority='high';}\n   pictures.append(figure);\n  }\n  for(const n of old.values())n.remove();\n  const links=Array.isArray(section.references)?section.references:[];\n  const signature=JSON.stringify(links);\n  if(refs.dataset.signature!==signature){\n   refs.replaceChildren();let count=0;\n   for(const link of links){\n    try{\n     const u=new URL(link.url);if(!/^https?:$/.test(u.protocol)||u.username||u.password)continue;\n     const a=replyNode('a',link.label||u.hostname);a.href=u.href;a.title=u.href;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';\n     if(!count++)refs.append(replyNode('span','Források:'));refs.append(a);\n    }catch{}\n   }\n   refs.dataset.signature=signature;\n  }\n }\n for(const n of existing.values())n.remove();\n if(!live){\n  if(!sourceTarget){sourceTarget=root.querySelector('.native-flow-refs a')?.parentElement;if(sourceTarget)sourceTarget.id='replySourceSection';}\n  $('answerSources').hidden=!sourceTarget||!sourceTarget.querySelector('a');\n }\n}";
