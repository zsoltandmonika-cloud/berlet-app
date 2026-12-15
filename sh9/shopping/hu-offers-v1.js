(function(){
'use strict';
let seq=0;
const panel=document.getElementById('huOffers'), money=n=>n.toLocaleString('hu-HU',{useGrouping:'always'})+' Ft';
const el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt)a.textContent=txt;if(cls)a.className=cls;return a};
const external=(label,url)=>{const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
const pic=(url,cls)=>{const a=el('img','',cls);a.loading='lazy';a.referrerPolicy='no-referrer';a.alt='';a.onerror=()=>a.remove();a.src=url;return a};
const sites={
 'Élelmiszer':['arneni.com','shoppy.hu'],
 'Drogéria & Szépség':['shoppy.hu','arneni.com'],
 'Divat & Stílus':['glami.hu'],
 'Otthon & Háztartás':['favi.hu','biano.hu'],
 'Elektronika':['argep.hu','olcsobbat.hu']
};
function sources(q,cat){
 const area=el('details'),nav=el('div','','huSources');
 area.append(el('summary','Kiegészítő keresés a Google-ben ↗'),nav);
 const domains=new Set([...(sites[cat]||[]),'arukereso.hu','argep.hu','olcsobbat.hu',...Object.values(sites).flat()]);
 for(const d of domains)nav.append(external(d,'https://www.google.hu/search?hl=hu&gl=hu&q='+encodeURIComponent('site:'+d+' '+q)));
 return area;
}
function card(a,low,related){
 const box=el('article','',low?'huBest':''),body=el('div','','huInfo'),shop=el('small');
 const link=external('',a.url),price=el('div','','huPrice'),photo=el('div','','huPhoto');
 link.className='huOffer';
 if(a.image)photo.append(pic(a.image,'huPic'));
 else photo.textContent='◇';
 if(a.icon)shop.append(pic(a.icon,'huIcon'));
 shop.append(document.createTextNode(a.shop+(a.multiple?' · több üzlet':'')));
 const title=el('b',a.title);link.title=a.title+' · '+a.shop;
 body.append(title,shop);
 if(related)body.append(el('span','Kapcsolódó','huRelated'));
 price.append(el('em',money(a.price)));
 if(a.delivery===null)price.append(el('small','Szállítás ismeretlen'));
 else if(a.delivery===0)price.append(el('small','Ingyenes szállítás'));
 else price.append(el('small','+'+money(a.delivery)),el('small','Össz. '+money(a.total)));
 if(low)price.querySelector('em').setAttribute('aria-label','Legkisebb egyező termékár '+money(a.price));
 link.append(photo,body,price);
 const add=el('button','＋');add.type='button';add.title='Smart List';add.setAttribute('aria-label','Smart Listhez adás · '+a.title);
 add.onclick=()=>{try{sessionStorage.setItem('sho-list-offer-draft',a.title.slice(0,100));location.assign('./smart-list.html?draft=offer')}catch{noteError()}};
 function noteError(){panel.querySelector('p').textContent='A lista nem érhető el.'}
 box.append(link,add);return box;
}
// Title matching is a relevance check, not a compatibility guarantee.
function words(value){
 return String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/(\d)[,.](\d)/g,'$1dec$2').replace(/([a-z])(\d)/g,'$1 $2').replace(/(\d)([a-z])/g,'$1 $2')
  .split(/[^a-z0-9]+/).filter(Boolean).map(t=>/^(filters?|szuro|szenszuro|hepaszuro|szurobetet|cserefilter|csereszuro)$/.test(t)?'szuro':t);
}
function matching(query,rows){
 if(/^\d{8,14}$/.test(query))return rows;
 const terms=words(query);
 return rows.filter(row=>{
  const tokens=new Set(words(row.title));
  if(!terms.every(t=>tokens.has(t)))return false;
  return !['tok','folia','vedofolia','uvegfolia','tavkapcsolo','tarto','kabel','szuro','adapter','case','cover'].some(t=>tokens.has(t)&&!terms.includes(t));
 });
}
window.shoOffers=async function(q,cat){
 const id=++seq;panel.replaceChildren();panel.hidden=q.length<3;
 if(panel.hidden)return;
 const title=el('h2','Ajánlatok forintban'),note=el('p','Árak lekérése…'),list=el('div');
 note.setAttribute('role','status');
 panel.append(title,note,list,sources(q,cat));
 if(document.activeElement===document.getElementById('searchInput'))document.activeElement.blur();
 requestAnimationFrame(()=>{if(id===seq)panel.scrollIntoView({block:'start',behavior:'instant'})});
 let result;
 try{result=await window.SHOP_STORE_REGISTRY_V1.offers(q)}catch{result={status:'unavailable'}}
 if(id!==seq)return;
 if(result.status!=='ok'){
 note.textContent=({unconfigured:'Az élő árakhoz még hiányzik a szolgáltatói kulcs.',login:'Az árakhoz jelentkezz be a családi fiókba.',quota:'A szolgáltató keresési kerete elfogyott.'})[result.status]||'Az árak most nem érhetők el.';
 return;
 }
 const rows=result.rows;
 if(!rows.length){note.textContent='Nincs forintban árazott találat. Próbálj pontosabb terméknevet.';return}
 const matched=new Set(matching(q,rows));
 const sorted=rows.slice().sort((a,b)=>a.price-b.price||(a.total??Infinity)-(b.total??Infinity));
 const best=sorted.find(x=>matched.has(x))?.price;
 title.textContent=rows.length+' ajánlat · Ár ↑';
 note.textContent='Google Shopping · '+q;
 list.className='huRows';
 const filters=el('div','','huFilters');
 const only=el('button','Csak névegyezés ('+matched.size+')');
 only.type='button';only.setAttribute('aria-pressed','false');
 if(matched.size&&matched.size<rows.length){
  filters.append(only);
  only.onclick=()=>{
   const on=only.getAttribute('aria-pressed')!=='true';
   only.setAttribute('aria-pressed',String(on));
   for(const box of list.children)box.hidden=on&&box.hasAttribute('data-related');
   title.textContent=(on?matched.size:rows.length)+' ajánlat · Ár ↑';
  };
 }
 if(!matched.size)filters.append(el('small','Csak kapcsolódó találatok'));
 if(matched.size>1)filters.append(el('small','Legjobb egyező ár','huLegend'));
 panel.insertBefore(filters,list);
 for(const a of sorted){
  const related=!matched.has(a);
  const box=card(a,!related&&matched.size>1&&a.price===best,related);
  if(related)box.setAttribute('data-related','');
  list.append(box);
 }
};
})();
