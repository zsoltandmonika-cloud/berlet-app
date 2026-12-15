(function(){
'use strict';
let seq=0;
const panel=document.getElementById('huOffers'), money=n=>n.toLocaleString('hu-HU')+' Ft';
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
function card(a,low){
 const box=el('article','',low?'huBest':''),body=el('div'),shop=el('small');
 if(a.image)box.append(pic(a.image,'huPic'));
 if(a.icon)shop.append(pic(a.icon,'huIcon'));
 shop.append(document.createTextNode(a.shop+(a.multiple?' · több üzlet':'')));
 body.append(shop,el('b',a.title));
 if(low)body.append(el('strong','Legalacsonyabb ismert végösszeg'));
 body.append(el('em',money(a.total??a.price)),el('small',a.total===null?'A szállítás díja nem ismert':money(a.price)+' + '+money(a.delivery)+' szállítás'));
 const row=el('div','','huLinks'),add=el('button','＋ Smart List');add.type='button';
 add.onclick=()=>{try{sessionStorage.setItem('sho-list-offer-draft',a.title.slice(0,100));location.assign('./smart-list.html?draft=offer')}catch{add.textContent='A lista nem érhető el'}};
 row.append(external('Ajánlat ↗',a.url),add);body.append(row);box.append(body);return box;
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
 note.textContent='Google Shopping · '+q+' · Ellenőrizd a modellt és a kiszerelést.';
 const matched=matching(q,rows),others=rows.filter(x=>!matched.includes(x));
 if(!matched.length)note.textContent='Nincs teljes névegyezés. A kapcsolódó találatok eltérő modellek is lehetnek.';
 function group(parent,subset,primary){
 const known=subset.filter(x=>x.total!==null),unknown=subset.filter(x=>x.total===null);
 for(const [items,label] of [[known,'Szállítással együtt'],[unknown,'Termékár szerint · szállítás nélkül']]){
  if(!items.length)continue;
  const section=el('section');section.append(el('h3',label+' ↑'));parent.append(section);
  let i=0;
  function more(){const end=Math.min(i+5,items.length);for(;i<end;i++)section.append(card(items[i],primary&&items===known&&known.length>1&&items[i].total===known[0].total));
   if(i<items.length){const b=el('button','További ajánlatok');b.type='button';b.onclick=()=>{b.remove();more()};section.append(b)}}
  more();
 }
 }
 group(list,matched,true);
 if(others.length){
  const extra=el('details');extra.append(el('summary','Kapcsolódó találatok ('+others.length+')'));
  extra.open=!matched.length;list.append(extra);group(extra,others,false);
 }
};
})();
