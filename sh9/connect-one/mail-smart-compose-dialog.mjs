import {createAiPresenceWave} from './mail-ai-presence-wave.mjs?v=20270102-glass3';
import {makeComposeRequest,checkComposeResponse,reviewComposeDraft,COMPOSE_CONSENT} from './mail-smart-compose.mjs';
import {attachNativeDictation} from './mail-native-dictation-v1.mjs';
// Candidate only. Caller must supply a verified, separate new-mail transport,
// current session/account binding, consent gating, and a body-only insertion callback.
export function attachSmartComposeDialog({root,canEdit,insert,generateDraft,available,signal,en=false,onVisibilityChange=()=>{}}){
 if(typeof generateDraft!=='function'||typeof available!=='function'||typeof insert!=='function'||typeof canEdit!=='function'||!signal||signal.aborted||available()!==true)throw Error('unavailable');
 const doc=root.ownerDocument,win=doc.defaultView,tr=(hu,english)=>en?english:hu;
 const node=(tag,text='',cls='')=>{const el=doc.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el};
 const button=(text)=>{const b=node('button',text);b.type='button';return b};
 const spark=()=>{const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),p=doc.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d','M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3ZM19 1v7m-3.5-3.5h7');svg.append(p);return svg};
 const launch=button(tr('Levél írása Lénával','Write with Léna'));launch.prepend(spark());launch.className='co-reply-launch';launch.setAttribute('aria-haspopup','dialog');
 const dialog=node('dialog','','co-reply-dialog co-ai-dialog');dialog.dataset.aiMode='compose';if(typeof dialog.showModal!=='function')throw Error('unavailable');
 const head=node('header'),brand=node('div'),heading=node('h2','Smart Compose by Léna');heading.id='co-smart-compose-heading';dialog.setAttribute('aria-labelledby',heading.id);
 brand.append(heading,node('small',tr('Csak levéljavaslat. A küldésről te döntesz.','Draft only. You decide when to send.')));brand.className='co-ai-brand';const aiMark=spark();aiMark.classList.add('co-ai-mark');const uiVersion=node('span','UI 2.0','co-ai-version');uiVersion.title=tr('A kezelőfelület verziója','Interface version');const titleRow=node('div','','co-ai-title-row');heading.before(titleRow);titleRow.append(heading,createAiPresenceWave(doc));head.append(aiMark,brand,uiVersion);
 const panel=node('div','','co-reply-panel'),status=node('p','','co-reply-status');status.setAttribute('role','status');
 function field(name,label,max,rows){const wrap=node('label',label),input=node('textarea');input.name=name;input.maxLength=max;input.rows=rows;input.autocomplete='off';wrap.append(input);return {wrap,input}}
 const prompt=field('instruction',tr('Miről szóljon a leveled?','What should your email say?'),1200,3),review=field('preview',tr('Szerkeszthető levéljavaslat','Editable draft'),2000,5);
 const settings=node('div','','co-reply-settings');
 function select(name,label,options){const wrap=node('label',label),input=node('select');input.name=name;for(const [v,hu,english] of options){const o=node('option',tr(hu,english));o.value=v;input.append(o)}wrap.append(input);settings.append(wrap);return input}
 const language=select('language',tr('Nyelv','Language'),[['auto','Automatikus','Auto'],['hu','Magyar','Hungarian'],['en','Angol','English']]);
 const tone=select('tone',tr('Hangnem','Tone'),[['neutral','Semleges','Neutral'],['warm','Kedves','Warm'],['formal','Hivatalos','Formal']]);
 const length=select('length',tr('Hossz','Length'),[['standard','Normál','Standard'],['brief','Rövid','Brief'],['detailed','Részletes','Detailed']]);
 const speech=node('div','','co-reply-speech'),mic=button(tr('Diktálás','Dictate')),speechLanguage=button(''),speechStatus=node('small');speechStatus.setAttribute('role','status');speech.append(mic,speechLanguage,speechStatus);
 const notice=node('small',tr('A Készítés vagy Finomítás gomb jóváhagyja az utasítás és a kiválasztott javaslat OpenAI API-feldolgozását. Ne adj meg érzékeny vagy azonosító adatot. Biztonsági adatmegőrzés általában legfeljebb 30 nap.','Generate or Refine authorizes OpenAI API processing of the instruction and selected draft. Do not enter sensitive or identifying data. Abuse-monitoring retention may generally last up to 30 days.'));
 const result=node('section','','co-reply-result'),warnings=node('p','','co-reply-warnings'),approval=node('label',tr('Ellenőriztem a levéljavaslat tényállításait és vállalásait.','I reviewed the draft facts and commitments.')),confirm=node('input');confirm.type='checkbox';approval.prepend(confirm);result.append(review.wrap,warnings,approval);result.hidden=true;
 const footer=node('footer'),cancel=button(tr('Mégse','Cancel')),generate=button(tr('Készítés','Generate')),apply=button(tr('Beillesztés','Insert'));apply.hidden=true;cancel.dataset.replyAction='cancel';generate.dataset.replyAction='generate';apply.dataset.replyAction='insert';const generateLabel=node('span');generate.replaceChildren(spark(),generateLabel);footer.append(cancel,generate,apply);
 panel.append(prompt.wrap,speech,notice,settings,result,status);dialog.append(head,panel,footer);
 let turn=null,pending=false,listening=false,request=null,checked=null,blocked=false;
 const active=()=>root.isConnected&&canEdit()&&available()===true&&!signal.aborted;
 const openActive=()=>dialog.open&&!!turn&&!turn.signal.aborted&&active();
 let voice;
 function sync(){
  launch.disabled=!active();generate.disabled=!openActive()||pending||listening||blocked||!prompt.input.value.trim()||(!result.hidden&&!review.input.value.trim());
  dialog.dataset.aiBusy=String(pending);
  generateLabel.textContent=pending?tr('Készül…','Drafting…'):result.hidden?tr('Készítés','Generate'):tr('Finomítás','Refine');
  apply.hidden=result.hidden;apply.disabled=!openActive()||pending||listening||blocked||!checked||!confirm.checked||checked.draft!==review.input.value.trim();
  for(const field of [prompt.input,review.input,language,tone,length,confirm])field.disabled=pending;
  voice?.sync();
 }
 const key=()=>JSON.stringify([prompt.input.value.trim(),language.value,tone.value,length.value]);
 let generatedKey=null;
 function clear(){turn?.abort();turn=null;voice?.cancel();pending=listening=blocked=false;request=checked=null;generatedKey=null;prompt.input.value=review.input.value=status.textContent=warnings.textContent='';confirm.checked=false;result.hidden=apply.hidden=true;}
 const observer=new win.MutationObserver(()=>{if(!active())close()});
 function close(){clear();observer.disconnect();if(dialog.open)dialog.close();sync();onVisibilityChange()}
 function open(){if(!active()||dialog.open)return;clear();turn=new AbortController();language.value='auto';tone.value='neutral';length.value='standard';dialog.showModal();observer.observe(doc.body,{childList:true,subtree:true});sync();onVisibilityChange()}
 voice=attachNativeDictation({input:prompt.input,button:mic,languageButton:speechLanguage,status:speechStatus,root:dialog,en,isActive:openActive,canStart:()=>openActive()&&!pending,onBusy:v=>{listening=v;sync()}});
 function recheck(){checked=null;confirm.checked=false;if(!request||generatedKey!==key()||result.hidden)return;try{checked=reviewComposeDraft(review.input.value,request)}catch{status.textContent=tr('Ellenőrizd a tényeket és vállalásokat.','Check the facts and commitments.')} }
 generate.onclick=async()=>{
  if(generate.disabled||!openActive())return;
  const run=turn,settingsKey=key();let submitted;
  try{submitted=makeComposeRequest({requestId:win.crypto.randomUUID(),instruction:prompt.input.value,language:language.value,tone:tone.value,length:length.value,preview:result.hidden?null:review.input.value})}
  catch{status.textContent=tr('Ellenőrizd az utasítást és távolítsd el az érzékeny adatokat.','Check the instruction and remove sensitive information.');return}
  pending=true;checked=null;confirm.checked=false;status.textContent=tr('Léna fogalmaz…','Léna is drafting…');sync();
  try{
   const raw=await generateDraft(submitted,run.signal,COMPOSE_CONSENT);
   if(run!==turn||!openActive()||settingsKey!==key())return;
   const answer=checkComposeResponse(raw,submitted);
   request=submitted;generatedKey=settingsKey;review.input.value=answer.draft;result.hidden=false;checked=answer;
   warnings.textContent=answer.missingFacts.length?tr('Lilli: ellenőrizd a hiányzó részleteket, dátumokat, számokat és vállalásokat.','Lilli: review missing details, dates, numbers and commitments.'):'';
   status.textContent='';
  }catch(e){if(run===turn&&openActive()){
   if(['terminal_unverified','coordinator_unknown','timeout'].includes(e?.message))blocked=true;
   status.textContent=tr('A levéljavaslat nem ellenőrizhető. A leveled változatlan.','Draft could not be verified. Your message is unchanged.');
  }}finally{if(run===turn){pending=false;if(!openActive())close();else sync()}}
 };
 dialog.oninput=e=>{if(e.target!==confirm){recheck()}sync()};
 apply.onclick=()=>{if(apply.disabled||!openActive())return;try{
  const verified=reviewComposeDraft(review.input.value,request);if(verified.draft!==checked?.draft||generatedKey!==key())return;
  if(insert(verified.draft)==='inserted')close();else status.textContent=tr('A szöveg nem illeszthető be változtatás nélkül.','Draft cannot be inserted without altering existing text.');
 }catch{status.textContent=tr('Ellenőrizd a javaslatot.','Review the draft.')}};
 launch.onclick=open;cancel.onclick=close;dialog.oncancel=e=>{e.preventDefault();close()};signal.addEventListener('abort',close,{once:true});
 const form=root.querySelector('form');if(!form)throw Error('unavailable');form.before(launch);root.append(dialog);sync();
 return {open,sync,isOpen:()=>dialog.open};
}
