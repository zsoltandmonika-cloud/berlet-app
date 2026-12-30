// Existing plain provider draft. Save and send are separate explicit actions.
import {recipientAddress} from './recipient-intelligence.mjs';
export function draftFields(values){
 const fields={};
 for(const k of ['to','cc','bcc']){
  if(typeof values[k]!=='string')throw Error('invalid_mail_recipient');
  const rows=values[k].split(/[;,]/).map(s=>s.trim()).filter(Boolean).map(recipientAddress);
  if(rows.length>50||rows.some(x=>!x))throw Error('invalid_mail_recipient');
  fields[k]=rows;
 }
 for(const [k,max] of [['subject',998],['body',16000]]){if(typeof values[k]!=='string'||values[k].length>max||values[k].includes('\0'))throw Error('invalid_mail_action');fields[k]=values[k]}
 return fields;
}
export function createExistingDraftEditor({draft,accountLabel,en=false,request,onSaved,onSent,onCancel,isActive=()=>true,dictation=null,doc=document}){
 const tr=(hu,english)=>en?english:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('section','','co-panel co-compose co-compose-screen'),form=make('form','','co-compose-fields'),inputs={},initial={};
 const header=make('header','','co-signature-editor-head');header.append(make('h2',tr('Piszkozat szerkesztése','Edit draft')));root.append(header,make('p',accountLabel,'co-caption'));
 for(const [key,label,max] of [['to',tr('Címzett','To'),13000],['cc','CC',13000],['bcc','BCC',13000],['subject',tr('Tárgy','Subject'),998],['body',tr('Üzenet','Message'),16000]]){
  const wrap=make('label',label,'co-compose-label'),input=make(key==='body'?'textarea':'input');
  if(key!=='body')input.type='text';else input.rows=9;
  input.name=key;input.maxLength=max;input.autocomplete='off';input.value=Array.isArray(draft[key])?draft[key].join('; '):draft[key];
  initial[key]=input.value;inputs[key]=input;wrap.append(input);form.append(wrap);
 }
 const status=make('p','','co-caption');status.setAttribute('role','status');
 const check=make('input');check.type='checkbox';
 const confirmation=make('label',tr(' Ellenőriztem a mentett levelet és címzetteket.',' I reviewed the saved message and recipients.'),'co-compose-confirm');confirmation.prepend(check);
 const bar=make('div','','co-toolbar'),save=make('button',tr('Piszkozat mentése','Save draft'),'co-tool'),send=make('button',tr('Küldés','Send'),'co-tool'),cancel=make('button',tr('Vissza','Back'),'co-tool');
 save.type=send.type=cancel.type='button';bar.append(save);send.classList.add('co-signature-send');cancel.classList.add('co-signature-back');cancel.setAttribute('aria-label',tr('Vissza','Back'));cancel.textContent='‹';send.textContent='';send.setAttribute('aria-label',tr('Küldés','Send'));send.title=tr('Küldés','Send');const ns='http://www.w3.org/2000/svg',plane=doc.createElementNS(ns,'svg'),outline=doc.createElementNS(ns,'path');plane.setAttribute('viewBox','0 0 24 24');plane.setAttribute('aria-hidden','true');outline.setAttribute('d','M22 2 15 22 11 13 2 9 22 2 M11 13 22 2');plane.append(outline);send.append(plane);header.prepend(cancel);header.append(send);
 let busy=false,uncertain=false,closed=false,voiceBusy=false,voiceControls=null;
 const dirty=()=>Object.entries(inputs).some(([k,v])=>v.value!==initial[k]);
 const update=()=>{
  const locked=busy||uncertain||closed;
  save.disabled=locked||voiceBusy||!dirty();send.disabled=locked||voiceBusy||dirty()||!check.checked||!draft.to.length||!draft.body.trim();
  check.disabled=locked||voiceBusy||dirty();cancel.disabled=busy;
  for(const el of Object.values(inputs))el.disabled=locked;voiceControls?.sync();
 };
 form.oninput=e=>{if(e.target!==check){check.checked=false;status.textContent=dirty()?tr('Küldés előtt mentsd a módosításokat.','Save changes before sending.'):''}update()};
 check.onchange=update;
 form.onsubmit=e=>e.preventDefault();
 cancel.onclick=()=>{if(busy)return;if(!closed&&!uncertain&&dirty()&&!globalThis.confirm?.(tr('Elveted a nem mentett módosításokat?','Discard unsaved changes?')))return;closed=true;voiceControls?.dispose();onCancel()};
 async function mutate(action){
  if(!isActive()||busy||uncertain||closed||voiceBusy)return;
  let fields={};
  if(action==='draft-update'){
   if(!dirty())return;
   try{fields=draftFields(Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])))}catch{status.textContent=tr('Ellenőrizd a címzetteket és a levél tartalmát.','Check recipients and message content.');return}
  }else if(dirty()||!check.checked||!draft.to.length||!draft.body.trim()||!globalThis.confirm?.(tr('Elküldöd ezt a mentett piszkozatot?','Send this saved draft?')))return;
  busy=true;update();status.textContent=tr('Feldolgozás…','Working…');
  try{
   const r=await request({action,confirmed:true,draftId:draft.draftId,expectedRevision:draft.revision,...fields});
   if(r?.accepted!==true||r.action!==action||r.draftId!==draft.draftId)throw Error('mail_draft_outcome_unknown');
   closed=true;if(isActive())(action==='draft-update'?onSaved:onSent)();
  }catch(e){
   uncertain=['mail_draft_changed','mail_draft_outcome_unknown','session_changed','request_failed','invalid_live_response'].includes(e?.message)||!['invalid_mail_recipient','invalid_mail_action','mail_write_disabled','mail_write_consent_required','provider_permission_denied','reauthentication_required','mail_sender_changed','mail_action_rejected','mail_draft_not_editable','provider_rate_limited','rate_limited'].includes(e?.message);
   status.textContent=uncertain?tr('A piszkozat megváltozott vagy a művelet eredménye bizonytalan. Frissítsd a Piszkozatok és Elküldött mappát; ne ismételd meg automatikusan.','Draft changed or outcome uncertain. Refresh Drafts and Sent; do not retry automatically.'):tr('A művelet nem sikerült. Ellenőrizd a fiók jogosultságát és a levél adatait.','Could not complete the action. Check account permission and message data.');
  }finally{busy=false;check.checked=false;update()}
 }
 save.onclick=()=>mutate('draft-update');send.onclick=()=>mutate('draft-send');form.append(confirmation,bar,status);root.append(form);if(typeof dictation==='function')voiceControls=dictation({root,inputs,status,isActive,canStart:()=>!busy&&!closed&&!uncertain,onBusy:value=>{voiceBusy=value;check.checked=false;update()},en,doc});update();return root;
}
