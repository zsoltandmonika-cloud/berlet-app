import {createMailSendFeedback} from './mail-send-feedback.mjs?v=1';
import {createRecipientViewport} from './mail-recipient-viewport.mjs?v=20261230-1';
import {attachNativeDictation} from './mail-native-dictation-v1.mjs?v=20261230-2';
import {recipientAddress,recipientSuggestions,participantGroups} from './recipient-intelligence.mjs?v=20261230-predictive-1';
import {initialComposeBody} from './account-preferences.mjs';
// In-memory, plain-text composer. Never persists drafts or sends without explicit confirmation.
const addressPattern=/^[^\s<>(),;:"\\@]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/;
function addresses(value,required=false){
 const rows=value.split(/[;,]/).map(s=>s.trim()).filter(Boolean);
 if((required&&!rows.length)||rows.length>50||rows.some(s=>s.length>254||!addressPattern.test(s)))throw Error('invalid_mail_recipient');
 return rows;
}
export function composePayload({action,to='',cc='',bcc='',subject='',body='',messageId,folder,provider='outlook',fullCompose=false,attachments=[],draft=false}){
 if(!['send','reply','forward'].includes(action)||typeof body!=='string'||body.length>16000||body.includes('\0')||action!=='forward'&&!draft&&!body.trim())throw Error('invalid_mail_action');
 if(action==='send'){
  if(typeof subject!=='string'||subject.length>998||subject.includes('\0'))throw Error('invalid_mail_action');
  return {action:draft?'draft-create':action,confirmed:true,to:addresses(to,!draft),cc:addresses(cc),subject,body,...(fullCompose?{bcc:addresses(bcc),attachments}: {})};
 }
 if(typeof messageId!=='string'||!messageId||(provider==='gmail'?folder!==undefined:typeof folder!=='string'||!folder))throw Error('invalid_mail_action');
 return {action,confirmed:true,messageId,...(provider==='gmail'?{}:{folder}),body,...(action==='forward'?{to:addresses(to,true)}:{}),...(fullCompose?{attachments}:{})};
}
export function createMailComposer({action,replyAssistant=null,composeAssistant=null,provider='outlook',accountLabel,original=null,signature='',onSubmit,onCancel,onSaveDraft=null,onDraftSaved=null,fullCompose=false,en=false,historyScope=null,loadHistory=null,historyAutoLoad=true,onClearHistory=()=>{},onEnableHistory=()=>{},isActive=()=>true,doc=document}){
 if(!['send','reply','forward'].includes(action)||typeof onSubmit!=='function'||typeof onCancel!=='function')throw Error('invalid_mail_action');
 const node=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=node('section','','co-panel co-compose co-compose-screen'),form=node('form','','co-compose-fields');
 const tr=(hu,english)=>en?english:hu;
 const heading={send:en?'New mail':'Új levél',reply:en?'Reply':'Válasz',forward:en?'Forward':'Továbbítás'}[action];
 const header=node('header','','co-signature-editor-head');header.append(node('h2',heading));root.append(header,node('p',tr('Küldő fiók: ','From: ')+accountLabel,'co-caption'));
 if(original)root.append(node('p',tr('Eredeti tárgy: ','Original subject: ')+(original.title||tr('(Nincs tárgy)','(No subject)'))));
 const inputs={};const extended=fullCompose===true;
 // New mail uses only the explicit Send button. Reviewed Smart Answer keeps
 // its existing direct-send flow; legacy replies and forwards are unchanged.
 const directSend=action==='send';
 const singleSend=action==='reply'&&replyAssistant?.singleSend===true;
 const requiresConfirmation=!directSend&&!singleSend;
 function field(key,label,tag='input',max=998){
  const wrap=node('label',label,'co-compose-label'),input=node(tag);
  input.name=key;input.maxLength=max;input.autocomplete='off';input.spellcheck=key==='body'||key==='subject';
  if(tag==='textarea')input.rows=9;else input.type='text';
  wrap.append(input);form.append(wrap);inputs[key]=input;
 }
 if(action!=='reply')field('to','Címzett(ek), vesszővel vagy pontosvesszővel elválasztva','input',13000);
 if(action==='send'){field('cc','Másolat (CC)','input',13000);if(extended)field('bcc',tr('Titkos másolat (BCC)','Blind copy (BCC)'),'input',13000);field('subject','Tárgy');}
 if(action==='reply'){
  if(!Array.isArray(original?.replyTargets)||!original.replyTargets.length||!original.replyTargets.every(x=>typeof x==='string'&&addressPattern.test(x)))throw Error('mail_reply_target_unavailable');
  form.append(node('p',tr('Válasz címzettje: ','Reply to: ')+original.replyTargets.join('; '),'co-caption'));
 }
 if(action==='forward')form.append(node('p',provider==='gmail'?'A teljes eredeti levél (fejlécek és mellékletek) .eml fájlként kerül továbbításra, legfeljebb 5 MiB eredeti levélméretig. Ellenőrizd a címzetteket.':'Az eredeti üzenet és annak mellékletei is továbbításra kerülhetnek. Ellenőrizd a címzetteket.','co-caption'));
 let historyPanel=null,historyVersion=0,historyController=null,historyRows=[],historyGroups=[],historyState='idle',historyEnabled=historyAutoLoad;
 if(historyScope&&typeof loadHistory==='function'&&inputs.to){
  const area=node('section','','co-mail-recipient-history'),heading=node('strong',tr('Címzettjavaslatok','Recipient suggestions')),hint=node('p','','co-caption'),list=node('div','','co-recipient-suggestions');
  hint.setAttribute('role','status');
  const clear=node('button',tr('Javaslatok törlése','Clear suggestions'),'co-tool'),enable=node('button',tr('Javaslatok engedélyezése','Enable suggestions'),'co-tool');
  clear.type=enable.type='button';area.append(heading,hint,list,clear,enable);
  inputs.to.parentNode.after(area);area.hidden=true;historyPanel=area;
  let activeKey='to';
  function show(key){activeKey=key;const label=inputs[key].parentNode;if(label.nextElementSibling!==area)label.after(area);area.hidden=false;area.dataset.recipientField=key;recipientViewport.schedule();}
  const active=()=>root.isConnected&&isActive()&&!closed&&!busy&&!uncertain;
  const recipientViewport=createRecipientViewport({root,area,getInput:()=>inputs[activeKey],isActive:active,doc});
  function invalidateHistory(){historyVersion++;historyController?.abort();historyController=null;historyRows=[];historyGroups=[];list.replaceChildren()}
  function allExisting(){return ['to','cc','bcc'].flatMap(k=>(inputs[k]?.value??'').split(/[;,]/).map(recipientAddress).filter(Boolean))}
  function select(members){
   if(!active()||!historyEnabled)return;
   const field=inputs[activeKey],parts=field.value.split(/[;,]/),tail=parts.pop()??'';
   // An incomplete last token is the search query, not a recipient.
   if(recipientAddress(tail))parts.push(tail);
   const used=new Set(allExisting().map(x=>x.toLowerCase()));
   for(const m of members){const email=recipientAddress(m.email);if(email&&!used.has(email.toLowerCase())){parts.push(email);used.add(email.toLowerCase())}}
   const result=parts.map(x=>x.trim()).filter(Boolean);
   if(result.length>50){hint.textContent=tr('Túl sok címzett.','Too many recipients.');return}
   field.value=result.join('; ')+'; ';check.checked=false;update();render();
  }
  function render(){
   if(!active())return;
   recipientViewport.schedule();list.replaceChildren();clear.hidden=!historyEnabled;enable.hidden=historyEnabled;
   if(!historyEnabled){hint.textContent=tr('A javaslatok kikapcsolva ebben a munkamenetben.','Suggestions disabled for this session.');return}
   if(historyState!=='ready')return;
   const value=inputs[activeKey].value,query=(value.split(/[;,]/).at(-1)??'').trim();
   heading.textContent=tr('Címzettjavaslatok','Recipient suggestions')+' · '+({to:'To',cc:'CC',bcc:'BCC'}[activeKey]);
   const existing=allExisting().filter(x=>x.toLowerCase()!==query.toLowerCase());
   try{
    const rows=recipientSuggestions({scope:historyScope,rows:historyRows,query,exclude:existing,limit:5,ranking:'predictive'});
    for(const r of rows){
     const b=node('button','','co-tool co-predictive-recipient');b.type='button';b.dataset.recipientEmail=r.email;
     const avatar=node('span',(Array.from(r.name||r.email)[0]||'?').toLocaleUpperCase(),'co-recipient-avatar');avatar.setAttribute('aria-hidden','true');
     const copy=node('span','','co-recipient-copy');copy.append(node('strong',r.name||r.email),node('small',r.name?r.email:''));
     const source=r.count>1?tr('Gyakori','Frequent'):r.lastUsedAt?tr('Korábbi','Recent'):tr('Névjegy','Contact');
     b.append(avatar,copy,node('small',source,'co-recipient-source'));b.onclick=()=>select([r]);list.append(b);
    }
    if(query&&!rows.length)list.append(node('p',tr('Nincs találat. A cím kézzel is beírható.','No matches. Enter an address manually.'),'co-caption'));
    if(!query&&activeKey==='to')for(const g of participantGroups({scope:historyScope,groups:historyGroups,limit:2})){
     const b=node('button',tr('Korábbi csoport: ','Recent group: ')+g.members.map(x=>x.name||x.email).join(', '),'co-tool co-recipient-group');b.type='button';b.onclick=()=>select(g.members);list.append(b);
    }
   }catch{hint.textContent=tr('A javaslatok nem érhetők el.','Suggestions unavailable.')}
  }
  async function fetchHistory(){
   if(!active()||!historyEnabled||historyState==='loading'||historyState==='ready')return;
   historyState='loading';const version=++historyVersion;historyController=new AbortController();
   hint.textContent=tr('Korábbi címzettek betöltése…','Loading recent recipients…');
   try{
    const data=await loadHistory({signal:historyController.signal});
    if(version!==historyVersion||!active())return;
    if(!Array.isArray(data?.rows)||data.rows.length>150||!Array.isArray(data.groups)||data.groups.length>15||typeof data.complete!=='boolean')throw Error('invalid_recipient_history');
    const account=historyScope.accounts[0],binding={profile:historyScope.profile,ownerId:historyScope.ownerId,sessionId:historyScope.sessionId,provider:account.provider,connectionId:account.connectionId};
    historyRows=[...data.rows.map(r=>({...r,...binding,source:'history'})),...(Array.isArray(data.contacts)?data.contacts.slice(0,250).map(r=>({...r,...binding,source:'contact'})):[])];historyGroups=data.groups.map(r=>({...r,...binding}));
    historyState='ready';hint.textContent=data.complete?tr('Korábban használt címzettek.','Previously used recipients.'):tr('Legutóbbi címzettek, részleges előzmények.','Recent recipients, partial history.');if(data.contactsState==='consent')hint.textContent+=tr(' · Címjegyzékhez külön fiókengedély szükséges.',' · Address book requires separate account consent.');else if(['ready','partial'].includes(data.contactsState))hint.textContent+=tr(' · Címjegyzék',' · Address book');render();
   }catch{if(version===historyVersion&&active()){historyState='idle';hint.textContent=tr('A korábbi címzettek nem érhetők el. Kézzel továbbra is beírhatók.','Recent recipients unavailable. Manual entry remains available.')}}
  }
  clear.onclick=()=>{invalidateHistory();historyState='idle';historyEnabled=false;onClearHistory();render()};
  enable.onclick=()=>{historyEnabled=true;onEnableHistory();render();void fetchHistory()};
  for(const key of ['to','cc','bcc'])if(inputs[key]){
   inputs[key].addEventListener('focus',()=>{show(key);render();void fetchHistory()});
   inputs[key].addEventListener('input',()=>{show(key);render();void fetchHistory()});
   inputs[key].addEventListener('keydown',e=>{if(e.key==='Escape'){area.hidden=true;recipientViewport.stop();e.stopPropagation()}});
  }
  form.addEventListener('focusin',e=>{if(!area.contains(e.target)&&!['to','cc','bcc'].some(k=>inputs[k]===e.target)){area.hidden=true;recipientViewport.stop()}});
  if(!historyEnabled){clear.hidden=true;hint.textContent=tr('A javaslatok kikapcsolva ebben a munkamenetben.','Suggestions disabled for this session.')}else enable.hidden=true;
 }
 field('body',tr('Üzenet','Message'),'textarea',16000);
 inputs.body.value=initialComposeBody(signature);
 if(signature.trim())inputs.body.setSelectionRange?.(0,0);
 let attachments=[],reading=false,picker=null,filesList=null;
 const FILE_LIMIT=2*1024*1024;
 if(extended){
  const area=node('section','','co-mail-attachment-list');
  const label=node('label',tr('📎 + Csatolmányok','📎 + Attachments'),'co-compose-label');
  picker=node('input');picker.type='file';picker.multiple=true;label.append(picker);
  filesList=node('div');area.append(label,node('p',tr('Legfeljebb 10 fájl, összesen 2 MiB.','Up to 10 files, 2 MiB total.'),'co-caption'),filesList);form.append(area);
  function renderFiles(){
   filesList.replaceChildren();
   attachments.forEach((f,i)=>{
    const row=node('div','','co-mail-attachment-row'),remove=node('button',tr('Eltávolítás','Remove'),'co-tool');
    remove.type='button';remove.disabled=busy||closed||uncertain||reading;
    remove.onclick=()=>{attachments.splice(i,1);check.checked=false;renderFiles();update()};
    row.append(node('span',f.name+' · '+Math.ceil(f.size/1024)+' KB'),remove);filesList.append(row);
   });
  }
  picker.onchange=async()=>{
   if(busy||closed||uncertain||reading)return;
   const selected=[...picker.files];picker.value='';check.checked=false;
   if(attachments.length+selected.length>10||attachments.reduce((n,f)=>n+f.size,0)+selected.reduce((n,f)=>n+f.size,0)>FILE_LIMIT){status.textContent=tr('A csatolmányok meghaladják a méret- vagy darabszámkorlátot.','Attachment size or count limit exceeded.');update();return}
   reading=true;update();renderFiles();
   try{
    const pending=[];
    for(const f of selected){
     if(!f.size||f.name.length>180||/[\x00-\x1f\x7f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(f.name)||/^[. ]|[. ]$/.test(f.name))throw Error('invalid_mail_attachment');
     const bytes=new Uint8Array(await f.arrayBuffer());let binary='';
     for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
     pending.push({name:f.name,size:f.size,contentBytes:btoa(binary)});
    }
    if(!closed)attachments.push(...pending);
    status.textContent='';
   }catch{status.textContent=tr('A fájl nem csatolható.','Could not attach the file.')}
   finally{reading=false;renderFiles();update()}
  };
 }
 const status=node('p','','co-caption');status.setAttribute('role','status');
 const check=node('input');check.type='checkbox';
 const confirmation=node('label',tr(' Ellenőriztem a küldő fiókot, a címzést és a szöveget.',' I checked the sending account, recipients and message.'),'co-compose-confirm');confirmation.prepend(check);
 const controls=node('div','','co-toolbar'),submit=node('button','Küldés','co-tool'),cancel=node('button','Mégse','co-tool');
 submit.type=directSend?'button':'submit';submit.disabled=true;cancel.type='button';
 const draftButton=extended&&action==='send'&&typeof onSaveDraft==='function'?node('button',tr('Piszkozat mentése','Save draft'),'co-tool'):null;
 if(draftButton)draftButton.type='button';
 let busy=false,closed=false,uncertain=false,dictating=false,voice=null,assistant=null,reviewState=null;
 const reviewAllowed=()=>!reviewState?.commitment||reviewState.approvedBody===inputs.body.value;
 const buildSendPayload=()=>composePayload({action,provider,fullCompose:extended,attachments,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),messageId:original?.id,folder:original?.folder});
 const validNewMail=()=>{try{buildSendPayload();return true}catch{return false}};
 const update=()=>{submit.disabled=busy||closed||uncertain||reading||dictating||!isActive()||!!assistant?.isOpen()||!reviewAllowed()||(directSend?!validNewMail():singleSend?!inputs.body.value.trim():!check.checked);if(draftButton)draftButton.disabled=busy||closed||uncertain||reading||dictating||!!assistant?.isOpen();if(picker)picker.disabled=busy||closed||uncertain||reading;if(filesList)for(const b of filesList.querySelectorAll('button'))b.disabled=busy||closed||uncertain||reading;if(historyPanel)for(const b of historyPanel.querySelectorAll('button'))b.disabled=busy||closed||uncertain||reading;voice?.sync();assistant?.sync()};
 if(action==='send'){
  const bodyLabel=inputs.body.parentNode,wrap=node('div','','co-native-dictation-field'),mic=node('button','','co-native-dictation-mic'),language=node('button','','co-native-dictation-language'),hint=node('small','','co-native-dictation-status');
  mic.type=language.type='button';hint.setAttribute('role','status');
  const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS('http://www.w3.org/2000/svg','path');
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');path.setAttribute('d','M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8');icon.append(path);mic.append(icon);
  bodyLabel.replaceWith(wrap);wrap.append(bodyLabel,language,mic,hint);
  voice=attachNativeDictation({input:inputs.body,button:mic,languageButton:language,status:hint,root,en,doc,isActive,canStart:()=>!busy&&!closed&&!uncertain&&!reading,onBusy:value=>{dictating=value;check.checked=false;update()}});
 }
 check.onchange=update;
 form.oninput=e=>{if(e.target!==check){check.checked=false;if(reviewState?.commitment&&e.target===inputs.body){reviewState.approvedBody=null;reviewState.checkbox.checked=false;reviewState.label.textContent=inputs.body.value===reviewState.originalBody?reviewState.commitment:tr('Ellenőriztem a módosított válasz vállalásait.','I reviewed the commitments in the edited reply.');}update()}};
 cancel.onclick=()=>{if(!busy&&!reading){if(!closed&&!uncertain&&(attachments.length||Object.entries(inputs).some(([k,v])=>v.value!==(k==='body'?initialComposeBody(signature):'')))&&!globalThis.confirm?.(tr('Elveted a nem mentett levelet?','Discard the unsaved message?')))return;voice?.cancel();closed=true;historyVersion++;historyController?.abort();historyRows=[];historyGroups=[];attachments=[];onCancel()}};
 if(draftButton)draftButton.onclick=async()=>{
  if(busy||closed||uncertain||reading||dictating||assistant?.isOpen()||!isActive())return;
  if(!globalThis.confirm?.(tr('Mented a levelet a kiválasztott fiók Piszkozatok mappájába? Nem kerül elküldésre.','Save to this account’s Drafts folder? No email will be sent.')))return;
  let payload;try{payload=composePayload({action:'send',provider,fullCompose:true,draft:true,attachments,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]))})}
  catch{status.textContent=tr('Ellenőrizd a címzetteket és a levél tartalmát.','Check recipients and message content.');return}
  busy=true;update();cancel.disabled=true;check.disabled=true;Object.values(inputs).forEach(i=>i.disabled=true);status.textContent=tr('Piszkozat mentése…','Saving draft…');
  try{
   const r=await onSaveDraft(payload);
   if(r?.accepted!==true||r.action!=='draft-create'||typeof r.draftId!=='string')throw Error('mail_draft_outcome_unknown');
   closed=true;historyVersion++;historyController?.abort();historyRows=[];historyGroups=[];historyPanel?.remove();attachments=[];filesList?.replaceChildren();
   Object.values(inputs).forEach(i=>i.value='');status.textContent=tr('Piszkozat mentve a szolgáltatónál. Nem küldtünk levelet.','Draft saved by provider. No email was sent.');
   if(isActive()&&typeof onDraftSaved==='function')onDraftSaved(r);
  }catch(e){
   uncertain=!['mail_write_disabled','mail_write_consent_required','provider_permission_denied','reauthentication_required','mail_sender_changed','invalid_mail_action','invalid_mail_recipient','invalid_mail_attachment','attachment_too_large','request_too_large','mail_action_rejected','provider_rate_limited','rate_limited'].includes(e?.message);
   status.textContent=uncertain?tr('A mentés eredménye bizonytalan. Frissítsd a Piszkozatok mappát; ne ismételd automatikusan.','Draft result uncertain. Refresh Drafts; do not retry automatically.'):tr('A mentés nem sikerült. Ellenőrizd a fiók jogosultságát és a levél adatait.','Could not save. Check account permission and message data.');
  }finally{busy=false;cancel.disabled=false;check.disabled=closed||uncertain;Object.values(inputs).forEach(i=>i.disabled=closed||uncertain);check.checked=false;update()}
 };
 const sendMessage=async()=>{
  if(busy||closed||uncertain||reading||dictating||assistant?.isOpen()||!isActive()||!reviewAllowed()||(requiresConfirmation&&!check.checked))return;
  let payload;try{payload=buildSendPayload()}
  catch{status.textContent='Ellenőrizd a címzetteket és a levél tartalmát.';return}
  if(extended&&!attachments.length&&/(?:csatol(?:tam|om|va|mány)|mellékel(?:tem|ve)|attached|attachment|enclosed)/iu.test(inputs.body.value)&&!globalThis.confirm?.(tr('A levél szövege csatolmányt említ, de nincs kiválasztott fájl. Ennek ellenére elküldöd?','The message mentions an attachment, but no file is selected. Send anyway?')))return;
  const feedback=createMailSendFeedback({win:doc.defaultView,button:submit,isActive});
  feedback.prepare();
  busy=true;update();cancel.disabled=true;check.disabled=true;Object.values(inputs).forEach(i=>i.disabled=true);status.textContent='Kérés elküldése…';
  try{
   const r=await onSubmit(payload);
   if(r?.accepted!==true||r.action!==action)throw Error('mail_action_outcome_unknown');
   feedback.accepted(r,action);
   closed=true;historyVersion++;historyController?.abort();historyRows=[];historyGroups=[];historyPanel?.remove();status.textContent=(provider==='gmail'?'A Gmail':'Az Outlook')+' elfogadta a küldési kérést. Ez nem kézbesítési igazolás.';
   Object.values(inputs).forEach(i=>i.value='');reviewState?.notice.remove();reviewState=null;attachments=[];filesList?.replaceChildren();check.checked=false;
  }catch(e){
   feedback.dispose();
   const code=e?.message;
   const safe=['mail_reply_target_unavailable','mail_reply_target_changed','mail_identity_unavailable','mail_sender_changed','mail_write_disabled','mail_write_consent_required','provider_permission_denied','reauthentication_required','invalid_mail_action','invalid_mail_recipient','mail_action_rejected','provider_rate_limited','rate_limited','request_too_large','message_too_large','invalid_mail_attachment','attachment_too_large','authentication_required','unauthorized_profile','connection_not_found'];
   uncertain=!safe.includes(code);
   status.textContent=uncertain?'A küldés eredménye bizonytalan (SEND-UNKNOWN). Ellenőrizd az Elküldött és a Piszkozatok mappát; ne küldd újra automatikusan.':(code==='mail_write_disabled'||code==='mail_write_consent_required'?'Az írási engedély még nincs aktiválva.':['request_too_large','message_too_large'].includes(code)?'A levél túllépi a pilot méretkorlátját.':'A küldési kérést nem fogadták el.')+(singleSend?' (SEND-'+code.toUpperCase().replaceAll('_','-')+')':'');
  }finally{
   busy=false;cancel.disabled=false;check.disabled=closed||uncertain;
   Object.values(inputs).forEach(i=>i.disabled=closed||uncertain);check.checked=false;update();
  }
 };
 // An implicit Enter or requestSubmit must never send a new mail. Only the
 // explicit, enabled header button invokes the existing validated send path.
 form.onsubmit=e=>{e.preventDefault();if(!directSend)void sendMessage()};
 if(directSend)submit.onclick=()=>{if(!submit.disabled)void sendMessage()};
 if(draftButton)controls.append(draftButton);if(requiresConfirmation)form.append(confirmation);form.append(controls,status);root.append(form);
 form.id='co-signature-compose-form';submit.setAttribute('form',form.id);submit.classList.add('co-signature-send');cancel.classList.add('co-signature-back');cancel.setAttribute('aria-label',tr('Mégse','Cancel'));cancel.textContent='‹';submit.textContent='';submit.setAttribute('aria-label',tr('Küldés','Send'));submit.title=tr('Küldés','Send');const ns='http://www.w3.org/2000/svg',plane=doc.createElementNS(ns,'svg'),outline=doc.createElementNS(ns,'path');plane.setAttribute('viewBox','0 0 24 24');plane.setAttribute('aria-hidden','true');outline.setAttribute('d','M22 2 15 22 11 13 2 9 22 2 M11 13 22 2');plane.append(outline);submit.append(plane);header.prepend(cancel);header.append(submit);
 const assistantConfig=action==='reply'?replyAssistant:action==='send'?composeAssistant:null;
 if(assistantConfig)queueMicrotask(()=>{
  const canEdit=()=>root.isConnected&&isActive()&&!busy&&!closed&&!uncertain&&!reading&&!dictating;
  if(!canEdit())return;
  // Only the composer edits the body. Preserve the entire current value, even
  // if the owner changed the original signature. Never truncate or overwrite.
  const insert=(draft,reviewMeta=null)=>{
   if(!canEdit()||!assistant?.isOpen())return 'inactive';
   const current=inputs.body.value,clean=draft.trim();
   if(!clean||current.includes(clean))return 'duplicate';
   const lines=value=>value.trim().split(/\r?\n/).map(line=>line.trim()).join('\n');
   if(signature.trim()&&('\n'+lines(clean)+'\n').includes('\n'+lines(signature)+'\n'))return 'signature';
   const next=clean+(current&&current!==initialComposeBody(signature)?'\n\n':'')+current;
   if(next.length>inputs.body.maxLength)return 'too_long';
   inputs.body.value=next;inputs.body.setSelectionRange(clean.length,clean.length);
   inputs.body.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
   if(singleSend&&reviewMeta){
    reviewState?.notice.remove();reviewState=null;
    if(reviewMeta.warning||reviewMeta.commitment){
     const notice=node('aside','','co-reply-warnings co-inline-reply-review');notice.setAttribute('role','group');
     notice.append(node('strong',tr('Lilli · Ellenőrizd küldés előtt','Lilli · Check before sending')));
     if(reviewMeta.warning)notice.append(node('span',reviewMeta.warning));
     const commitment=reviewMeta.commitment||'',checkbox=node('input'),label=node('span',commitment);
     reviewState={notice,commitment,checkbox,label,originalBody:next,approvedBody:null};
     if(commitment){checkbox.type='checkbox';const row=node('label','','co-inline-commitment');row.append(checkbox,label);notice.append(row);checkbox.onchange=()=>{if(reviewState?.checkbox===checkbox){reviewState.approvedBody=checkbox.checked?inputs.body.value:null;update()}};}
     inputs.body.parentNode.after(notice);
    }
    update();
   }
   return 'inserted';
  };
  try{
   assistant=assistantConfig.attach({root,canEdit,insert,canAutoInsert:()=>canEdit()&&inputs.body.value===initialComposeBody(signature),onVisibilityChange:update});
   if(assistantConfig.open)assistant.open();
   update();
  }catch{status.textContent=tr('Léna nem érhető el. Folytasd kézzel.','Léna is unavailable. Continue manually.')}
 });
 update();
 return root;
}
