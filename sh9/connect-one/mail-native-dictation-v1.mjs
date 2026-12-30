// Explicit browser dictation; no SHO paid transcription service, no automatic send.
export function insertDictation(value,start,end,text,max){
 const clean=String(text??'').trim();
 if(!clean||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>value.length)return null;
 const before=value.slice(0,start),after=value.slice(end);
 const left=before&&!/\s$/u.test(before)?' ':'',right=after&&!/^\s|^[.,!?;:]/u.test(after)?' ':'';
 const insertion=left+clean+right;
 if(max>=0&&value.length-(end-start)+insertion.length>max)return null;
 return {value:before+insertion+after,caret:start+insertion.length};
}
export function attachNativeDictation({input,button,languageButton=null,status,root,en=false,isActive=()=>true,canStart=()=>true,onBusy=()=>{},doc=root.ownerDocument,win=doc.defaultView||globalThis}){
 const Speech=win.SpeechRecognition||win.webkitSpeechRecognition,tr=(hu,english)=>en?english:hu;
 const label=tr('Üzenet diktálása','Dictate message'),idleTitle=tr('Diktálás a böngésző beszédfelismerésével; a szolgáltató feldolgozhatja a hangot.','Browser dictation; the speech provider may process audio.');
 let active=null,language=en?'en-US':'hu-HU';
 const valid=()=>root.isConnected&&isActive()&&!doc.hidden;
 function sync(){button.disabled=!Speech||(!active&&!canStart());button.setAttribute('aria-pressed',String(!!active));button.setAttribute('aria-label',active?tr('Diktálás leállítása','Stop dictation'):label);button.title=active?tr('Diktálás leállítása','Stop dictation'):Speech?idleTitle:tr('A böngésző nem támogatja a diktálást.','Browser dictation is unavailable.');
  if(languageButton){
   const english=language==='en-US';
   languageButton.textContent=english?'EN':'HU';
   languageButton.disabled=!Speech||!!active||!canStart();
   const title=english?tr('Diktálás: angol. Váltás magyarra.','Dictation: English. Switch to Hungarian.'):tr('Diktálás: magyar. Váltás angolra.','Dictation: Hungarian. Switch to English.');
   languageButton.title=title;languageButton.setAttribute('aria-label',title);
  }
 }
 function finish(run,{insert=false,message='',abort=false}={}){
  if(active!==run)return;
  const allowed=insert&&valid()&&input.value===run.value;
  active=null;run.rec.onresult=run.rec.onerror=run.rec.onend=null;
  win.clearTimeout(run.timer);run.observer?.disconnect();
  doc.removeEventListener('visibilitychange',run.hidden);
  win.removeEventListener('pagehide',run.cancel);win.removeEventListener('storage',run.storage);
  if(abort)try{run.rec.abort()}catch{}
  input.readOnly=run.readOnly;
  if(allowed&&run.spoken){
   const result=insertDictation(run.value,run.start,run.end,run.spoken,input.maxLength);
   if(result){input.value=result.value;input.setSelectionRange?.(result.caret,result.caret);input.dispatchEvent(new win.Event('input',{bubbles:true}));message=tr('Diktálás kész.','Dictation complete.')}
   else message=tr('A diktált szöveg túl hosszú.','Dictated text is too long.');
  }else if(insert&&valid())message=tr('Nem érkezett beilleszthető szöveg.','No text to insert.');
  onBusy(false);status.textContent=message;sync();
 }
 function cancel(){if(active)finish(active,{abort:true})}
 if(languageButton){
  languageButton.addEventListener('mousedown',e=>e.preventDefault());
  languageButton.addEventListener('click',()=>{
   if(!Speech||active||!valid()||!canStart())return;
   language=language==='hu-HU'?'en-US':'hu-HU';sync();
  });
 }
 button.addEventListener('mousedown',e=>e.preventDefault());
 button.addEventListener('click',()=>{
  if(active){try{active.rec.stop()}catch{cancel()}return}
  if(!Speech||!valid()||!canStart()||input.disabled||input.readOnly)return;
  let run;
  try{
   const rec=new Speech();
   run={rec,value:input.value,start:input.selectionStart??input.value.length,end:input.selectionEnd??input.value.length,readOnly:input.readOnly,spoken:''};
   active=run;rec.lang=language;rec.continuous=false;rec.interimResults=false;
   run.cancel=cancel;run.hidden=()=>{if(doc.hidden)cancel()};run.storage=e=>{if(!e.key||e.key==='hh-profile'||!valid())cancel()};
   rec.onresult=e=>{if(active!==run||!valid()){cancel();return}run.spoken=Array.from(e.results||[]).filter(r=>r.isFinal).map(r=>r[0]?.transcript?.trim()).filter(Boolean).join(' ')};
   rec.onerror=e=>finish(run,{abort:true,message:e.error==='not-allowed'||e.error==='service-not-allowed'?tr('Engedélyezd a mikrofont.','Allow microphone access.'):tr('A diktálás nem sikerült.','Dictation failed.')});
   rec.onend=()=>finish(run,{insert:true});
   doc.addEventListener('visibilitychange',run.hidden);win.addEventListener('pagehide',run.cancel);win.addEventListener('storage',run.storage);
   if(win.MutationObserver){run.observer=new win.MutationObserver(()=>{if(!valid())cancel()});run.observer.observe(doc.body,{childList:true,subtree:true})}
   run.timer=win.setTimeout(()=>finish(run,{abort:true,message:tr('A diktálás megszakadt.','Dictation timed out.')}),60000);
   input.readOnly=true;onBusy(true);sync();status.textContent=tr('Hallgatlak…','Listening…');rec.start();
  }catch{if(run)finish(run,{abort:true,message:tr('A diktálás nem elérhető.','Dictation unavailable.')});else status.textContent=tr('A diktálás nem elérhető.','Dictation unavailable.')}
 });
 sync();return Object.freeze({cancel,sync});
}
