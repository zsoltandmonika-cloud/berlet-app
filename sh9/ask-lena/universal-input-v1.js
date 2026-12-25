/* Ask Léna 2 Universal Input v1 — ephemeral, explicit-submit attachments. */
(function(){
'use strict';
const MIME=Object.freeze({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',txt:'text/plain',csv:'text/csv'});
const MAX=4*1024*1024,MAX_FILES=4;
const node=(tag,id,text)=>{const x=document.createElement(tag);if(id)x.id=id;if(text)x.textContent=text;return x};
function readData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('A fájl nem olvasható.'));r.readAsDataURL(blob)})}
async function normalize(file){
 if(!file?.size)throw Error('Üres fájl.');
 const originalName=(file.name||'beillesztett-kep.png').replace(/[\u0000-\u001f\u007f\/\\]/g,'_').slice(-170);
 let ext=originalName.split('.').pop().toLowerCase(),mime=MIME[ext],blob=file,name=originalName;
 if(!mime&&/^image\/(?:jpeg|png|webp)$/.test(file.type)){mime=file.type;ext=mime.split('/')[1];name='kep.'+ext}
 if(!mime)throw Error('Nem támogatott fájl. JPEG, PNG, WebP, PDF, DOCX, XLSX, TXT és CSV használható.');
 if(mime.startsWith('image/')){
  if(file.size>24*1024*1024)throw Error('A kép legfeljebb 24 MiB lehet a tömörítés előtt.');
  let bitmap;
  try{
   bitmap=await createImageBitmap(file);
   if(bitmap.width*bitmap.height>64000000)throw Error('A kép felbontása túl nagy.');
   const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
   const canvas=node('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.88));if(!blob)throw Error('A kép nem tömöríthető.');
   if(blob.size>MAX)throw Error('A tömörített kép túl nagy.');
   name=originalName.replace(/\.[^.]+$/,'')+'.jpg';mime='image/jpeg';
  }catch(e){throw Error(e?.message||'A kép nem olvasható.')}finally{bitmap?.close()}
 }else if(file.size>MAX)throw Error('A dokumentum legfeljebb 4 MiB lehet.');
 if((ext==='txt'||ext==='csv')&&blob.size>262144)throw Error('A szöveg vagy CSV legfeljebb 256 KiB lehet.');
 return {name,mime,data:await readData(blob),size:blob.size};
}
window.createLenaUniversalInput=function({field,draft,onChange,onMessage,isBusy,isAllowed}){
 let items=[],loading=false,generation=0;
 const plus=node('button','lenaInputPlus','+');plus.type='button';plus.setAttribute('aria-label','Csatolmány hozzáadása');plus.setAttribute('aria-expanded','false');plus.setAttribute('aria-controls','lenaInputMenu');
 const menu=node('div','lenaInputMenu');menu.hidden=true;menu.setAttribute('role','group');menu.setAttribute('aria-label','Csatolási lehetőségek');
 const bar=node('div','lenaInputChips');bar.hidden=true;bar.setAttribute('aria-label','Kiválasztott csatolmányok');
 const status=node('div','lenaInputStatus');status.hidden=true;status.setAttribute('role','status');
 const info=node('small',null,'Privát feldolgozás · küldéskor az OpenAI-hoz kerül · nincs webkeresés vagy SHO-előzménymentés.');
 const inputs={};
 function input(key,accept,capture,multiple){
  const el=node('input','lenaInput'+key);el.type='file';el.accept=accept;el.hidden=true;el.multiple=multiple;
  if(capture)el.setAttribute('capture',capture);
  el.addEventListener('change',()=>{const files=Array.from(el.files||[]);el.value='';void add(files)});
  field.append(el);inputs[key]=el;
 }
 input('Camera','image/*','environment',false);
 input('Gallery','image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',null,true);
 input('Files','.pdf,.docx,.xlsx,.txt,.csv,.jpg,.jpeg,.png,.webp',null,true);
 function close(){menu.hidden=true;plus.setAttribute('aria-expanded','false')}
 function action(id,label,fn){const b=node('button',id,label);b.type='button';b.addEventListener('click',()=>{if(isBusy()||loading||!isAllowed())return;close();fn()});menu.append(b)}
 action('lenaCameraAction','📷 Kamera',()=>inputs.Camera.click());
 action('lenaGalleryAction','🖼 Galéria',()=>inputs.Gallery.click());
 action('lenaFileAction','📎 Dokumentum / fájl',()=>inputs.Files.click());
 action('lenaPasteAction','📋 Beillesztés',async()=>{
  try{
   if(navigator.clipboard?.read){
    const clipboard=await navigator.clipboard.read(),files=[];
    for(const entry of clipboard){
     const type=entry.types.find(t=>/^image\/(?:png|jpeg|webp)$/.test(t));
     if(type){const b=await entry.getType(type);files.push(new File([b],'vagolap.'+type.split('/')[1],{type}));if(files.length>=MAX_FILES)break}
    }
    if(files.length){await add(files);return}
   }
   const text=await navigator.clipboard.readText();
   if(text)await add([new File([text],'vagolap.txt',{type:'text/plain'})]);
   else onMessage('A vágólapon nincs támogatott kép vagy szöveg.');
  }catch{onMessage('A vágólaphoz nincs hozzáférés. A kérdésmezőben Ctrl+V vagy a telefon Beillesztés parancsa is használható.');draft.focus()}
 });
 menu.append(info);field.prepend(plus);field.before(menu,bar,status);field.classList.add('universal-input-active');
 plus.addEventListener('click',()=>{if(isBusy()||loading||!isAllowed())return;menu.hidden=!menu.hidden;plus.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden)menu.querySelector('button').focus()});
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!plus.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();close();plus.focus()}});
 draft.addEventListener('paste',e=>{
  if(isBusy()||loading||!isAllowed())return;
  const files=Array.from(e.clipboardData?.items||[]).filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);
  if(files.length){e.preventDefault();void add(files)}
 });
 function render(){
  bar.replaceChildren();bar.hidden=!items.length;
  items.forEach((f,i)=>{
   const chip=node('div');chip.className='lena-input-chip';
   if(f.mime.startsWith('image/')){const img=node('img');img.alt='';img.src='data:'+f.mime+';base64,'+f.data;chip.append(img)}
   else {const icon=node('span',null,f.name.split('.').pop().toUpperCase());icon.className='lena-input-filetype';chip.append(icon)}
   const name=node('span',null,'M'+(i+1)+' · '+f.name);name.className='lena-input-name';name.title=f.name;
   const remove=node('button',null,'×');remove.type='button';remove.disabled=isBusy()||loading;remove.setAttribute('aria-label','Csatolmány eltávolítása: '+f.name);remove.addEventListener('click',()=>{if(isBusy()||loading)return;items.splice(i,1);render();onChange()});
   chip.append(name,remove);bar.append(chip);
  });
  status.hidden=!loading&&!items.length;status.textContent=loading?'Csatolmány előkészítése…':items.length+' fájl · '+(items.reduce((a,f)=>a+f.size,0)/1048576).toFixed(2)+' MiB / 4 MiB · privát';
  plus.disabled=isBusy()||loading||!isAllowed();if(plus.disabled)close();
 }
 async function add(files){
  if(!files.length||loading||isBusy()||!isAllowed())return;
  const ticket=++generation;loading=true;render();onChange();
  try{
   for(const file of files){
    if(items.length>=MAX_FILES)throw Error('Legfeljebb négy csatolmány választható.');
    const f=await normalize(file);
    if(ticket!==generation||!isAllowed())return;
    if(items.reduce((a,x)=>a+x.size,0)+f.size>MAX)throw Error('A csatolmányok összesen legfeljebb 4 MiB méretűek lehetnek.');
    items.push(f);
   }
   onMessage('');
  }catch(e){if(ticket===generation)onMessage(e.message||'A fájl nem csatolható.')}
  finally{if(ticket===generation){loading=false;render();onChange()}}
 }
 return {count:()=>items.length,loading:()=>loading,snapshot:()=>items.map(({name,mime,data})=>({name,mime,data})),clear:()=>{generation++;items=[];loading=false;close();render()},sync:render};
};
})();
