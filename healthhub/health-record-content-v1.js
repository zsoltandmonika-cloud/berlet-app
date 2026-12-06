/* HealthHub records content-first UI. Read-only metadata; original PDF handler
 * and manual/imported explanations remain authoritative. ?hhrecordscontent=0 restores legacy.
 * No document contents are transmitted, no AI calls, no database writes. */
(function(w,d){
 'use strict';
 var api={};
 function clean(v){return typeof v==='string'?v.replace(/\s+/g,' ').trim():''}
 function selected(record){
  var e=record&&(record.lenaExplanationManual||record.lenaExplanationImported);
  return e&&typeof e==='object'&&!Array.isArray(e)?{value:e,source:record.lenaExplanationManual?'manual':record.lenaExplanationImportedSource||'built_in'}:null;
 }
 function excerpt(e){
  var s=clean(e&&e.summary);if(!s)return '';
  // Do not rewrite, invent findings or drop qualifications. Show the original
  // summary verbatim; line-clamping is visual only, the full text opens on tap.
  return s;
 }
 function permitted(record,profile){return !!record&&record.profile===profile&&(profile==='zsolt'||profile==='monika')}
 function recordId(row){
  var m=(row.getAttribute('onclick')||'').match(/^(?:hhOpenDocumentDetail|openHrDocument)\('([^']+)'\)\s*;?$/);
  return m?m[1]:null;
 }
 api={selected:selected,excerpt:excerpt,permitted:permitted,recordId:recordId};
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(!w||!d)return;
 if(typeof w.HTMLDialogElement==='undefined'||typeof w.HTMLDialogElement.prototype.showModal!=='function')return;
 var q=new URLSearchParams(w.location.search);
 if(['hhrecordscontent','hhrecords1015','hhpremium','hhscrollselect'].some(function(k){return q.get(k)==='0'}))return;
 var previous=w.renderHealthSection;if(typeof previous!=='function')return;
 var generation=0,dialog=null,active=null,observer=null,queued=false,reading=false;
 var DB='healthhub-healthradar-v2';
 function profile(){try{return w.localStorage.getItem('hh-profile')==='m'?'monika':'zsolt'}catch(_){return null}}
 function en(){try{return w.localStorage.getItem('sh9-language-v1')==='en'}catch(_){return false}}
 function tr(hu,english){return en()?english:hu}
 function make(tag,cls,text){var n=d.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
 function read(ids){
  return new Promise(function(resolve,reject){
   var req=w.indexedDB.open(DB,1);
   req.onupgradeneeded=function(){req.transaction.abort()};
   req.onerror=function(){reject(Error('records_unavailable'))};
   req.onsuccess=function(){
    var db=req.result,map=new Map();
    try{
     var tx=db.transaction('documents','readonly'),store=tx.objectStore('documents');
     tx.oncomplete=function(){db.close();resolve(map)};
     tx.onabort=tx.onerror=function(){db.close();reject(Error('records_unavailable'))};
     ids.forEach(function(id){var r=store.get(id);r.onsuccess=function(){if(r.result)map.set(id,r.result)}});
    }catch(_){db.close();reject(Error('records_unavailable'))}
   };
  });
 }
 function recordsPage(){var p=d.getElementById('healthSection');return w.healthSectionKind==='records'&&p&&p.classList.contains('on')}
 function rows(){return Array.from(d.querySelectorAll('#healthSubContent .hhDocs1015 .hhRsmTrack .hhDocs1015Card'))}
 function close(restoreFocus){
  var last=active;active=null;
  if(dialog&&dialog.open)dialog.close();
  if(dialog)dialog.replaceChildren();
  if(restoreFocus!==false&&last&&last.row.isConnected&&profile()===last.profile)last.row.focus({preventScroll:true});
 }
 function buildDialog(){
  if(dialog)return dialog;
  dialog=make('dialog','hhRecordContentDialogV1');
  dialog.id='hhRecordContentDialogV1';
  dialog.setAttribute('aria-labelledby','hhRecordContentTitleV1');
  dialog.addEventListener('cancel',function(e){e.preventDefault();close()});
  dialog.addEventListener('close',function(){if(!dialog.open){active=null;dialog.replaceChildren()}});
  d.body.appendChild(dialog);return dialog;
 }
 function block(parent,title,items){
  if(!Array.isArray(items))return;
  var values=items.filter(function(x){return typeof x==='string'&&x.trim()});
  if(!values.length)return;
  var box=make('section','hhRcBlockV1');box.appendChild(make('h2','',title));
  var list=make('ul');values.forEach(function(x){list.appendChild(make('li','',x))});
  box.appendChild(list);parent.appendChild(box);
 }
 function renderDetail(record,row,owner){
  var modal=buildDialog(),s=selected(record),e=s&&s.value;
  modal.replaceChildren();modal.dataset.owner=owner;
  var shell=make('div','hhRcShellV1'),header=make('header','hhRcHeaderV1');
  var back=make('button','hhRcBackV1','‹ '+tr('Leletek','Medical records'));back.type='button';back.onclick=function(){close()};
  header.append(back,make('span','hhRcEyebrowV1',tr('EGÉSZSÉG · LELET','HEALTH · RECORD')));
  var body=make('main','hhRcBodyV1'),hero=make('section','hhRcHeroV1'),meta=make('div','hhRcMetaV1');
  var date=record.documentDate||'',dateLabel=date;
  if(/^\d{4}-\d{2}-\d{2}$/.test(date)){try{dateLabel=new Intl.DateTimeFormat(en()?'en-CA':'hu-HU',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))}catch(_){}}
  meta.append(make('span','',owner==='monika'?'Mónika':'Zsolt'));
  if(dateLabel)meta.append(make('time','',dateLabel));
  var originalMeta=row.querySelector('small');if(originalMeta&&originalMeta.textContent)meta.append(make('span','hhRcCategoryV1',originalMeta.textContent.replace(/\s*·\s*(Mónika|Zsolt)\s*$/,'')));
  var title=make('h1','',clean(e&&e.title)||clean(row.querySelector('b')?.textContent)||record.originalName||tr('Lelet','Record'));title.id='hhRecordContentTitleV1';
  hero.append(meta,title,make('p','hhRcFilenameV1',record.originalName||''));
  body.append(hero);
  var explanation=make('section','hhRcExplanationV1');explanation.append(make('h2','hhRcLenaV1','✦ '+tr('Léna magyarázata',"Léna’s explanation")));
  if(e){
   if(clean(e.summary)){var summary=make('div','hhRcSummaryV1');summary.append(make('h3','',tr('Röviden','In brief')),make('p','',e.summary));explanation.append(summary)}
   block(explanation,tr('A lelet fő pontjai','Key findings'),e.keyFindings);
   block(explanation,tr('Mit jelent közérthetően?','What does it mean?'),e.meaning);
   block(explanation,tr('Mire érdemes figyelni?','What to watch for'),e.attention);
   block(explanation,tr('Kérdések a következő kontrollra','Questions for the next appointment'),e.questions);
   var source=tr('Mentett Léna-magyarázat','Saved Léna explanation')+' · '+(s.source==='manual'?tr('egyedileg mentett','manually saved'):tr('importált','imported'));
   if(clean(e.reviewedAt))source+=' · '+tr('Ellenőrizve: ','Reviewed: ')+e.reviewedAt;
   explanation.append(make('p','hhRcProvenanceV1',source));
  }else explanation.append(make('p','hhRcMissingV1',tr('Ehhez a lelethez még nincs mentett Léna-magyarázat. Az eredeti dokumentum megnyitható.','No saved Léna explanation is available. You can open the original document.')));
  explanation.append(make('p','hhRcNoteV1',tr('A magyarázat tájékoztató jellegű, nem új diagnózis és nem kezelési utasítás.','The explanation is informational, not a new diagnosis or treatment instruction.')));
  body.append(explanation);
  var footer=make('footer','hhRcFooterV1'),pdf=make('button','hhRcPdfV1','▤  '+tr('Eredeti PDF megnyitása','Open original PDF'));
  if(!/\.pdf$/i.test(record.originalName||'')&&record.contentType!=='application/pdf')pdf.textContent='▤  '+tr('Eredeti dokumentum megnyitása','Open original document');
  pdf.type='button';pdf.onclick=function(){
   if(profile()!==owner||!active||active.id!==record.id||!permitted(record,owner)){close(false);return}
   close(false);
   if(typeof w.openHrDocument==='function')w.openHrDocument(record.id);
  };
  footer.append(pdf);shell.append(header,body,footer);modal.append(shell);
  active={id:record.id,profile:owner,row:row};
  if(!modal.open)modal.showModal();back.focus({preventScroll:true});
 }
 async function open(id,row){
  var owner=profile(),ticket=++generation;
  try{
   var result=await read([id]),record=result.get(id);
   if(ticket!==generation||!row.isConnected||!recordsPage()||profile()!==owner)return;
   if(!permitted(record,owner)){w.toast?.(tr('Válts a dokumentumhoz tartozó profilra.','Switch to the document’s profile.'));return}
   renderDetail(record,row,owner);
   try{w.navigator.vibrate?.(12)}catch(_){}
  }catch(_){w.toast?.(tr('A lelet részletei most nem tölthetők be.','Record details are unavailable.'))}
 }
 async function decorate(){
  if(w.healthSectionKind!=='records'||reading||typeof w.openHrDocument!=='function')return;
  var owner=profile(),items=rows().map(function(row){return {row:row,id:recordId(row)}}).filter(function(x){return x.id&&x.row.dataset.hhRecordContentV1!=='on'});
  if(!items.length||!owner)return;
  var ticket=generation,map;reading=true;
  try{map=await read(items.map(function(x){return x.id}))}catch(_){return}finally{reading=false}
  if(ticket!==generation||profile()!==owner||w.healthSectionKind!=='records'){schedule();return;}
  items.forEach(function(x){
   var row=x.row,record=map.get(x.id);if(!row.isConnected||!record||row.dataset.hhRecordContentV1==='on')return;
   var actions=row.querySelector('.hhRsmActions'),title=row.querySelector('b');if(!title||!actions)return;
   // Keep the legacy metadata/title/filter DOM unchanged; hide only its
   // duplicate action strip once the replacement is fully available.
   var s=permitted(record,owner)?selected(record):null;
   var info=make('div','hhRcPreviewV1');
   var label=s?tr('Léna kivonata','Léna summary'):permitted(record,owner)?tr('Nincs mentett magyarázat','No saved explanation'):tr('Másik profil · profilváltás szükséges','Other profile · switch profile');
   info.append(make('span','hhRcPreviewLabelV1','✦ '+label));
   var snippet=excerpt(s&&s.value);
   if(snippet)info.append(make('p','hhRcPreviewTextV1',snippet));
   var hint=make('span','hhRcChevronV1','›');hint.setAttribute('aria-hidden','true');
   row.append(info,hint);
   row.dataset.hhRecordContentV1='on';row.dataset.hhRecordOwnerV1=owner;actions.hidden=true;row.removeAttribute('onclick');row.onclick=null;
   row.setAttribute('role','button');row.tabIndex=0;
   row.setAttribute('aria-label',title.textContent+' · '+tr('Lelet megnyitása','Open record'));
   row.addEventListener('click',function(e){if(e.target.closest('.hhRsmActions'))return;open(x.id,row)});
   row.addEventListener('keydown',function(e){if(e.target!==row||!['Enter',' '].includes(e.key))return;e.preventDefault();open(x.id,row)});
  });
 }
 function schedule(){
  if(queued)return;queued=true;
  w.requestAnimationFrame(function(){queued=false;if(active&&(!recordsPage()||profile()!==active.profile))close(false);void decorate()});
 }
 w.renderHealthSection=async function(){var result=await previous.apply(this,arguments);if(active&&(!recordsPage()||profile()!==active.profile))close(false);await decorate();return result};
 function profileChanged(){generation++;close(false);rows().forEach(function(row){if(row.dataset.hhRecordContentV1==='on'&&row.dataset.hhRecordOwnerV1!==profile()){row.querySelector('.hhRcPreviewV1')?.remove();row.hidden=true}});schedule()}
 w.addEventListener('healthhub:profile-changed',profileChanged);
 w.addEventListener('storage',function(e){if(e.key==='hh-profile')profileChanged()});
 w.addEventListener('pagehide',function(){generation++;close(false)});
 w.addEventListener('sh9:languagechange',function(){if(active){close();}schedule()});
 function boot(){
  var container=d.getElementById('healthSection');if(!container)return;
  observer=new MutationObserver(schedule);observer.observe(container,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});schedule();
 }
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
 w.HH_RECORD_CONTENT_V1=Object.freeze(api);
})(typeof window==='undefined'?null:window,typeof document==='undefined'?null:document);
