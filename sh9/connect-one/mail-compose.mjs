import {initialComposeBody} from './account-preferences.mjs';
// In-memory, plain-text composer. Never persists drafts or sends without explicit confirmation.
const addressPattern=/^[^\s<>(),;:"\\@]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/;
function addresses(value,required=false){
 const rows=value.split(/[;,]/).map(s=>s.trim()).filter(Boolean);
 if((required&&!rows.length)||rows.length>50||rows.some(s=>s.length>254||!addressPattern.test(s)))throw Error('invalid_mail_recipient');
 return rows;
}
export function composePayload({action,to='',cc='',subject='',body='',messageId,folder,provider='outlook'}){
 if(!['send','reply','forward'].includes(action)||typeof body!=='string'||body.length>16000||body.includes('\0')||action!=='forward'&&!body.trim())throw Error('invalid_mail_action');
 if(action==='send'){
  if(typeof subject!=='string'||subject.length>998||subject.includes('\0'))throw Error('invalid_mail_action');
  return {action,confirmed:true,to:addresses(to,true),cc:addresses(cc),subject,body};
 }
 if(typeof messageId!=='string'||!messageId||(provider==='gmail'?folder!==undefined:typeof folder!=='string'||!folder))throw Error('invalid_mail_action');
 return {action,confirmed:true,messageId,...(provider==='gmail'?{}:{folder}),body,...(action==='forward'?{to:addresses(to,true)}:{})};
}
export function createMailComposer({action,provider='outlook',accountLabel,original=null,signature='',onSubmit,onCancel,doc=document}){
 if(!['send','reply','forward'].includes(action)||typeof onSubmit!=='function'||typeof onCancel!=='function')throw Error('invalid_mail_action');
 const node=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=node('section','','co-panel co-compose co-compose-screen'),form=node('form','','co-compose-fields');
 const heading={send:'Új levél',reply:'Válasz',forward:'Továbbítás'}[action];
 root.append(node('h2',heading),node('p','Küldő fiók: '+accountLabel,'co-caption'));
 if(original)root.append(node('p','Eredeti tárgy: '+(original.title||'(Nincs tárgy)')));
 const inputs={};
 function field(key,label,tag='input',max=998){
  const wrap=node('label',label,'co-compose-label'),input=node(tag);
  input.name=key;input.maxLength=max;input.autocomplete='off';input.spellcheck=key==='body'||key==='subject';
  if(tag==='textarea')input.rows=9;else input.type='text';
  wrap.append(input);form.append(wrap);inputs[key]=input;
 }
 if(action!=='reply')field('to','Címzett(ek), vesszővel vagy pontosvesszővel elválasztva','input',13000);
 if(action==='send'){field('cc','Másolat (CC)','input',13000);field('subject','Tárgy');}
 if(action==='reply'){
  if(!Array.isArray(original?.replyTargets)||!original.replyTargets.length||!original.replyTargets.every(x=>typeof x==='string'&&addressPattern.test(x)))throw Error('mail_reply_target_unavailable');
  form.append(node('p','Válasz címzettje: '+original.replyTargets.join('; '),'co-caption'));
 }
 if(action==='forward')form.append(node('p',provider==='gmail'?'A teljes eredeti levél (fejlécek és mellékletek) .eml fájlként kerül továbbításra, legfeljebb 5 MiB eredeti levélméretig. Ellenőrizd a címzetteket.':'Az eredeti üzenet és annak mellékletei is továbbításra kerülhetnek. Ellenőrizd a címzetteket.','co-caption'));
 field('body','Üzenet','textarea',16000);
 inputs.body.value=initialComposeBody(signature);
 if(signature.trim())inputs.body.setSelectionRange?.(0,0);
 const status=node('p','','co-caption');status.setAttribute('role','status');
 const check=node('input');check.type='checkbox';
 const confirmation=node('label',' Ellenőriztem a küldő fiókot, a címzést és a szöveget.','co-compose-confirm');confirmation.prepend(check);
 const controls=node('div','','co-toolbar'),submit=node('button','Küldés','co-tool'),cancel=node('button','Mégse','co-tool');
 submit.type='submit';submit.disabled=true;cancel.type='button';
 let busy=false,closed=false,uncertain=false;
 const update=()=>{submit.disabled=busy||closed||uncertain||!check.checked};
 check.onchange=update;
 form.oninput=e=>{if(e.target!==check){check.checked=false;update()}};
 cancel.onclick=()=>{if(!busy){closed=true;onCancel()}};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||closed||uncertain||!check.checked)return;
  let payload;try{payload=composePayload({action,provider,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),messageId:original?.id,folder:original?.folder})}
  catch{status.textContent='Ellenőrizd a címzetteket és a levél tartalmát.';return}
  busy=true;update();cancel.disabled=true;check.disabled=true;Object.values(inputs).forEach(i=>i.disabled=true);status.textContent='Kérés elküldése…';
  try{
   const r=await onSubmit(payload);
   if(r?.accepted!==true||r.action!==action)throw Error('mail_action_outcome_unknown');
   closed=true;status.textContent=(provider==='gmail'?'A Gmail':'Az Outlook')+' elfogadta a küldési kérést. Ez nem kézbesítési igazolás.';
   Object.values(inputs).forEach(i=>i.value='');check.checked=false;
  }catch(e){
   const code=e?.message;
   const safe=['mail_reply_target_unavailable','mail_reply_target_changed','mail_identity_unavailable','mail_sender_changed','mail_write_disabled','mail_write_consent_required','provider_permission_denied','reauthentication_required','invalid_mail_action','invalid_mail_recipient','mail_action_rejected','provider_rate_limited','rate_limited','request_too_large','message_too_large','authentication_required','unauthorized_profile','connection_not_found'];
   uncertain=!safe.includes(code);
   status.textContent=uncertain?'A küldés eredménye bizonytalan. Ellenőrizd az Elküldött mappát; ne küldd újra automatikusan.':code==='mail_write_disabled'||code==='mail_write_consent_required'?'Az írási engedély még nincs aktiválva.':['request_too_large','message_too_large'].includes(code)?'A levél túllépi a pilot méretkorlátját.':'A küldési kérést nem fogadták el.';
  }finally{
   busy=false;cancel.disabled=false;check.disabled=closed||uncertain;
   Object.values(inputs).forEach(i=>i.disabled=closed||uncertain);check.checked=false;update();
  }
 };
 controls.append(submit,cancel);form.append(confirmation,controls,status);root.append(form);
 return root;
}
