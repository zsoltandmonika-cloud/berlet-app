/* Cookbook Studio • Ask Léna 2 */
window.rebelChef=(()=>{
 const box=document.createElement('dialog');
 box.id='chefSheet';
 box.setAttribute('aria-labelledby','chefName');
 box.innerHTML=`
 <style>
 #chefSheet{background:#191e19;color:#fff4df;width:min(94vw,520px);border:1px solid #967e50;border-radius:22px;padding:0;max-height:90dvh;overflow:auto;overscroll-behavior:contain}
 #chefSheet::backdrop{background:#060905c9}
 #chefSheet header{display:flex;align-items:center;gap:12px;background:#232923;position:sticky;top:0;padding:12px 16px}
 #chefSheet img{width:56px;height:65px;border-radius:15px;object-fit:cover;object-position:center 22%}
 #chefSheet button{min-height:44px;background:#333c32;color:#fff4df;border:1px solid #78694c;border-radius:14px;padding:9px 14px;font-weight:650}
 #chefSheet button:disabled{opacity:.55}
 #chefSheet #chefSave{background:#e5c484;color:#1b2018;width:100%;margin-top:12px}
 #chefSheet article,#chefSheet footer{padding:0 18px 16px;line-height:1.5}
 #chefSheet h2,#chefSheet h3,#chefName{color:#ebcc91;margin:12px 0 4px}
 #chefSheet li{margin-bottom:5px}
 #chefSheet ol,#chefSheet ul{padding-left:21px}
 #chefSheet form{display:flex;gap:8px}
 #chefSheet input{min-width:0;flex:1;background:#111611;color:white;border:1px solid #78694c;border-radius:13px;padding:10px;font-size:16px}
 #chefSheet [hidden]{display:none!important}
 #chefNotice{margin:12px 0;overflow-wrap:anywhere}
 #chefSheet small{display:block;color:#d4cbb7}
 #homeView #chefOffer{background:#352f20!important;color:#ffe1a0!important;border:1px solid #b59860!important;white-space:nowrap;flex-shrink:0}
 </style>
 <header><img alt="" hidden><div style="flex:1"><strong id="chefName">Rebel Chef Léna</strong><small>Ask Léna 2 · Receptjavaslat</small></div><button id="chefClose" aria-label="Bezárás">✕</button></header>
 <article></article>
 <footer><p id="chefNotice" role="status"></p>
 <form><input aria-label="Kérés Lénának" maxlength="1200" required><button>Finomítás</button></form>
 <button id="chefSave" hidden>Mehet a recepttárba</button>
 <small id="chefHint" hidden>Jóváhagyás után készülnek a képek és a Golden Standard kártya, majd indul a mentés.</small></footer>`;
 document.body.append(box);
 const find=s=>box.querySelector(s), article=find('article'), form=find('form'), input=find('input'),
 save=find('#chefSave'),status=find('#chefNotice'),close=find('#chefClose');
 let draft=null,request=null,saving=false,artwork=null;
 function display(){
  article.replaceChildren();
  if(!draft)return;
  const add=(parent,tag,value)=>{const node=document.createElement(tag);node.textContent=value;parent.append(node);return node};
  add(article,'h2',draft.title);
  add(article,'small',[draft.category,draft.servings,draft.time,draft.difficulty].join(' · '));
  for(const [name,items,tag] of [['Hozzávalók',draft.ingredients,'ul'],['Elkészítés',draft.steps,'ol'],['Léna tippje',draft.notes,'ul']]){
   if(!items.length)continue;
   add(article,'h3',name);const list=add(article,tag,'');
   items.forEach(item=>add(list,'li',item));
  }
 }
 function update(){
  form.hidden=!!request||saving;
  form.querySelector('button').textContent=draft?'Finomítás':'Újra';
  input.placeholder='Pl. legyen diós, 40 darabra';
  close.disabled=saving;
  save.hidden=find('#chefHint').hidden=!draft||!!request||saving;
 }
 function dismiss(){
  if(saving)return;
  request?.abort();request=null;box.close();
 }
 close.onclick=dismiss;
 box.oncancel=e=>{e.preventDefault();dismiss()};
 async function ask(q){
  if(request||saving||!q)return;
  const run=request=new AbortController();
  const timer=setTimeout(()=>run.abort(),50000);
  status.textContent=draft?'Finomítom a receptet…':'Receptet készítek ehhez: '+q;
  update();
  try{
   const result=await window.HH_RECIPE_OWN_CLOUD_V1.rebelChef(q,draft,run.signal);
   if(run!==request)return;
   if(result.portrait){find('img').src='data:image/webp;base64,'+result.portrait;find('img').hidden=false}
   draft=normalizeStudioDraft(result.recipe);artwork=null;input.value='';
   display();box.scrollTop=0;status.textContent='Szeretnél valamit módosítani?';
  }catch(e){
   if(run!==request)return;
   input.value=q;
   status.textContent=run.signal.aborted?'Lejárt a várakozási idő. Próbáld újra.':e.message;
  }finally{clearTimeout(timer);if(run===request){request=null;update()}}
 }
 form.onsubmit=e=>{e.preventDefault();ask(input.value.trim())};
 function open(){
  const q=$('#search').value.trim();
  if(!q||box.open||saving||document.querySelector('dialog[open]'))return;
  draft=artwork=null;input.value='';display();box.showModal();box.scrollTop=0;ask(q);
 }
 function submit(){
  const q=norm($('#search').value.trim());
  if(!q)return;
  if(allRecipes().some(r=>!r.deleted&&norm(r.title+' '+r.category).includes(q))){
   activeCategory='Mind';favoritesOnly=false;renderHome();return;
  }
  open();
 }
 function offer(strip){
  if(!$('#search').value.trim())return;
  const b=document.createElement('button');b.id='chefOffer';b.className='chip';
  b.type='button';b.textContent='👩‍🍳 Rebel Chef · Új recept';b.onclick=open;strip.prepend(b);strip.scrollLeft=0;
 }
 save.onclick=async()=>{
  if(!draft||request||saving)return;
  saving=true;update();status.textContent='Készülnek a képek és a receptkártya…';
  try{
   if(artwork!==draft){
    resetStudio();studioEditingId=null;studioDraft=structuredClone(draft);studioFillEditor();
    await studioGenerateImage();
    if(!studioPhotoBlob||!studioProcessBlob)throw Error('Nem készült el mindkét kép. A receptet még nem mentettem. Próbáld újra.');
    artwork=draft;
   }
   status.textContent='Recept mentése…';
   const id=await studioFinalize();
   if(!id)throw Error('A mentést újrapróbálhatod.');
   box.close();$('#search').value='';renderHome();
  }catch(e){status.textContent=e.message}
  finally{saving=false;update()}
 };
 if($('#search').value.trim())renderChips();
 return {offer,submit};
})();
