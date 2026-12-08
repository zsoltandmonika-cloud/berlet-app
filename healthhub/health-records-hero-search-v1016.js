/* HealthHub v1016 · Records hero / shared medication action row: one existing search input moves into
   the hero beside the canonical profile pill. Never clone or rebind the input;
   moving it preserves all original input handlers, search values and data.
   Restore its original location on other HealthRadar subpages.
   ?hhrecords1016=0 bypasses this visual update. */
(function(w,d){
 'use strict';
 var qs;try{qs=new URLSearchParams(w.location.search)}catch(_){qs=null}
 if(qs&&(qs.get('hhrecords1016')==='0'||qs.get('hhrecords1015')==='0'||qs.get('hhpremium')==='0'))return;
 var original=null,source=null,scheduled=false,observer=null,rendering=0,savedSearch=null;
 function move(parent,node,before){if(node.parentNode===parent&&(!before||node.nextSibling===before))return; if(parent.moveBefore&&node.isConnected&&parent.isConnected){try{parent.moveBefore(node,before||null);return}catch(_){}}parent.insertBefore(node,before||null)}
 function medicationRow(page,search,input){
  var add=page.querySelector('#healthSubContent .hhMed657Add');if(!add)return false;
  var row=add.closest('.hhMedSearchAddRowV1');
  if(!row){row=d.createElement('div');row.className='hhMedSearchAddRowV1';add.parentNode.insertBefore(row,add);row.appendChild(add)}
  if(search.parentNode!==row)move(row,search,add);
  delete search.dataset.hhRecordsSearchPill;
  delete search.dataset.hhRecordsBodySearch;
  input.placeholder=en()?'Search':'Keresés';
  var label=en()?'+ Add':'+ Hozzáadás';if(add.textContent!==label)add.textContent=label;
  return true;
 }
 function style(){if(d.getElementById('hhMedSearchAddStyleV1'))return;var el=d.createElement('style');el.id='hhMedSearchAddStyleV1';el.textContent=`#healthSection #healthSubContent .hhMedSearchAddRowV1{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:center;width:100%;margin:0 0 6px;box-sizing:border-box} #healthSection #healthSubContent .hhMedSearchAddRowV1>.healthSearchWrap,#healthSection #healthSubContent .hhMedSearchAddRowV1>.hhMed657Add{position:static!important;display:flex!important;align-items:center;justify-content:center;transform:none!important;box-sizing:border-box!important;width:100%!important;max-width:none!important;min-width:0!important;height:44px!important;min-height:44px!important;margin:0!important;padding:0 10px!important;border-radius:999px!important;gap:6px;overflow:hidden} #healthSection #healthSubContent .hhMedSearchAddRowV1>.healthSearchWrap input{flex:1;min-width:0!important;width:100%!important;padding:0!important;margin:0!important;font:650 12px/1.3 system-ui,sans-serif!important;height:100%!important;min-height:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;outline:none!important;appearance:none!important;-webkit-appearance:none!important} #healthSection #healthSubContent .hhMedSearchAddRowV1>.healthSearchWrap:focus-within{outline:2px solid currentColor;outline-offset:-2px} #healthSection #healthSubContent .hhMedSearchAddRowV1>.hhMed657Add{white-space:nowrap;font-size:12px!important}`;d.head.appendChild(el)}
 function en(){try{return w.localStorage.getItem('sh9-language-v1')==='en'}catch(_){return false}}
 function locate(){
  var page=d.getElementById('healthSection');
  var hero=page&&page.querySelector('.healthSubHero');
  var input=page&&page.querySelector('#healthSearch');
  var search=input&&input.closest('.healthSearchWrap');
  if(search)savedSearch=search;else if(savedSearch){search=savedSearch;input=search.querySelector('#healthSearch')}
  return {page:page,hero:hero,input:input,search:search};
 }
 // Use the approved records artwork only after the actual asset loads.
 var recordsArt=null;
 function fallbackArt(){
  return './assets/quiet-luxury/health-hero-'+(d.documentElement.dataset.hhSystemProfile==='m'?'rose-gold':'platinum-silver')+'.webp';
 }
 function syncRecordsArt(hero,records){
  if(!records||d.documentElement.dataset.shoQuietLuxury!=='on'){if(recordsArt?.isConnected)recordsArt.remove();return}
  if(!recordsArt){
   recordsArt=new Image();recordsArt.className='hhRecordsHeroArtV1021';recordsArt.alt='';recordsArt.setAttribute('aria-hidden','true');
   recordsArt.onload=schedule;
   recordsArt.onerror=function(){
    if(recordsArt.dataset.hhRecordsArtFallback==='on'){if(recordsArt.isConnected)recordsArt.remove();return}
    recordsArt.dataset.hhRecordsArtFallback='on';
    recordsArt.setAttribute('src',fallbackArt());
   };
   recordsArt.src='./assets/quiet-luxury/records-hero-rose-gold-v2.webp?v=1023-d68fb23';
  }
  if(recordsArt.dataset.hhRecordsArtFallback==='on'&&recordsArt.getAttribute('src')!==fallbackArt()){
   if(recordsArt.isConnected)recordsArt.remove();
   recordsArt.setAttribute('src',fallbackArt());
  }
  if(recordsArt.complete&&recordsArt.naturalWidth>0&&recordsArt.parentNode!==hero)hero.appendChild(recordsArt);
 }
 var medicationArt=null;
 function syncMedicationArt(hero,medications){
  if(!medications||d.documentElement.dataset.shoQuietLuxury!=='on'){if(medicationArt?.isConnected)medicationArt.remove();return}
  if(!medicationArt){
   medicationArt=new Image();medicationArt.className='hhMedHeroArtV1024';medicationArt.alt='';medicationArt.setAttribute('aria-hidden','true');
   medicationArt.onload=schedule;medicationArt.src='./assets/quiet-luxury/medications-hero-rose-gold-v1.webp?v=1024-ad2dec9';
  }
  if(medicationArt.complete&&medicationArt.naturalWidth>0&&medicationArt.parentNode!==hero)hero.appendChild(medicationArt);
 }
 function reconcile(){
  if(rendering)return;
  var parts=locate(),page=parts.page,hero=parts.hero,input=parts.input,search=parts.search;
  if(!page||!hero||!search||!input)return;
  var records=w.healthSectionKind==='records',medications=w.healthSectionKind==='medications';
  if(records)page.dataset.hhRecordsHeroV2='on';else delete page.dataset.hhRecordsHeroV2;
  syncRecordsArt(hero,records);
  if(medications)page.dataset.hhMedHeroV1024='on';else delete page.dataset.hhMedHeroV1024;
  syncMedicationArt(hero,medications);
  if(records||medications){
   if(!original||!original.isConnected){
    // Anchor is retained at the exact original search location in the
    // scroll body; never throw away the original form or handler.
    if(search.parentNode&&search.parentNode!==hero&&!search.dataset.hhRecordsBodySearch&&!search.parentNode.classList?.contains('hhMedSearchAddRowV1')){
     original=d.createComment('Leletek search original slot v1016');
     search.parentNode.insertBefore(original,search);
     source=search.parentNode;
    }
   }
   if(medications&&medicationRow(page,search,input)){
    delete page.dataset.hhRecordsSearchV1016;
    input.setAttribute('aria-label',en()?'Search medications':'Keresés a gyógyszerek között');
    return;
   }
   if(records){
    // Put the one native input above the filter heading, even when no records match.
    var content=page.querySelector('#healthSubContent');
    var recordsCard=content&&content.querySelector('.hhDocs1015');
    var target=recordsCard&&(recordsCard.querySelector('.hhRsmToolbar')||recordsCard)||content;
    if(target){search.dataset.hhRecordsBodySearch='on';if(search.parentNode!==target||target.firstChild!==search)move(target,search,target.firstChild)}
   }else{
    delete search.dataset.hhRecordsBodySearch;
    if(search.parentNode!==hero)move(hero,search,null);
   }
   page.dataset.hhRecordsSearchV1016='on';
   if(search.dataset.hhRecordsSearchPill!=='on'){
    search.dataset.hhRecordsSearchPill='on';
    search.dataset.hhOriginalPlaceholder=input.getAttribute('placeholder')||'';
   }
   // The same original input searches either Leletek or Gyógyszerek.
   input.placeholder=records?(en()?'Search medical records…':'Lelet keresése…'):(en()?'Search medications…':'Gyógyszer keresése…');
   input.setAttribute('aria-label',records?(en()?'Search medical records':'Keresés a leletek között'):(en()?'Search medications':'Keresés a gyógyszerek között'));
   // The canonical sort button can be relocated without rebinding its inline
   // click handler; no second 'Sort' button and no duplicated result counter.
   var section=records&&page.querySelector('#healthSubContent .hhDocs1015');
   if(section){
    var heading=section.querySelector('.hhRsmHeading');
    var sort=section.querySelector('button[onclick*="hhToggleDocSort"]');
    var chips=section.querySelector('.hhRsmChips');
    var count=section.querySelector('.hhRsmCount');
    if(heading&&chips&&count&&d.documentElement.dataset.shoQuietLuxury==='on'){
     if(count.parentElement!==chips)chips.insertBefore(count,chips.firstChild);
     if(sort){if(sort.parentElement!==chips)chips.insertBefore(sort,count.nextSibling);sort.classList.add('hhDocs1016Sort')}
     section.dataset.hhDocsCompactV1016='on';
     section.dataset.hhRecordsSingleRow='on';
    }else if(heading&&chips&&count&&section.dataset.hhRecordsSingleRow==='on'){
     if(count.parentElement!==heading)heading.appendChild(count);
     if(sort&&sort.parentElement!==heading)heading.appendChild(sort);
     delete section.dataset.hhRecordsSingleRow;
    }
   }
  }else{
   if(search.dataset.hhRecordsSearchPill==='on'||search.closest('.hhMedSearchAddRowV1')){
    input.placeholder=en()?'Search HealthRadar…':(search.dataset.hhOriginalPlaceholder||'Keresés a HealthRadarban…');
    input.setAttribute('aria-label',en()?'Search HealthRadar':'Keresés a HealthRadarban');
    delete search.dataset.hhRecordsSearchPill;
    delete search.dataset.hhRecordsBodySearch;
   }
   if(original&&original.parentNode&&search.parentNode!==original.parentNode){
    original.parentNode.insertBefore(search,original.nextSibling);
   }else if(source&&source.isConnected&&search.parentNode!==source){
    source.insertBefore(search,source.firstChild);
   }
   var unused=page.querySelector('.hhMedSearchAddRowV1');if(unused&&!unused.querySelector('.healthSearchWrap'))unused.remove();
   delete page.dataset.hhRecordsSearchV1016;
  }
 }
 function schedule(){
  if(scheduled)return;
  scheduled=true;
  (w.requestAnimationFrame||function(f){return w.setTimeout(f,30)})(function(){
   scheduled=false;reconcile();
  });
 }
 function boot(){
  var page=d.getElementById('healthSection');
  if(!page)return;
  style();reconcile();
  if(observer)return;
  observer=new MutationObserver(function(changes){
   if(changes.some(function(c){return c.type==='childList'}))schedule();
  });
  observer.observe(page,{childList:true,subtree:true});
  new MutationObserver(schedule).observe(d.documentElement,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-hh-system-profile']});
  w.addEventListener('healthhub:profile-changed',schedule);
  w.addEventListener('sh9:languagechange',schedule);
  w.addEventListener('storage',function(e){if(e.key==='sh9-language-v1')schedule()});
  w.addEventListener('pageshow',schedule);
 }
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});
 else boot();
 var old=w.renderHealthSection;
 if(typeof old==='function')w.renderHealthSection=async function(){
  var parts=locate(),input=parts.input,search=parts.search,hero=parts.hero;
  var kindBefore=w.healthSectionKind,focused=input&&d.activeElement===input,owner;try{owner=w.localStorage.getItem('hh-profile')}catch(_){}
  var start=focused?input.selectionStart:null,end=focused?input.selectionEnd:null;
  rendering++;
  // Park the same input outside the replaceable results DOM while rendering.
  if(search&&hero&&(search.closest('.hhMedSearchAddRowV1')||search.dataset.hhRecordsBodySearch==='on'))move(hero,search,null);
  try{return await old.apply(this,arguments)}finally{
   rendering--;if(!rendering){reconcile();schedule();
    if(focused&&input.isConnected&&w.healthSectionKind===kindBefore&&(w.healthSectionKind==='medications'||w.healthSectionKind==='records')&&w.localStorage.getItem('hh-profile')===owner&&(d.activeElement===d.body||d.activeElement===input)){try{if(d.activeElement!==input)input.focus({preventScroll:true});if(start!==null)input.setSelectionRange(start,end)}catch(_){}}
   }
  }
 };
 w.HH_RECORDS_HERO_SEARCH_V1016=Object.freeze({version:'1016',refresh:schedule});
})(window,document);
