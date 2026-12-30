import {startUnifiedDictation} from '../voice-lab/voice-input-client-v1.mjs?v=1';
import '../shared/sho-global-cost-gauge-v1.js?v=1';

// Pure insertion: replace the explicit selection, not the surrounding draft or signature.
export function insertDictation({value,start,end,max,transcript,subject=false}){
 if(typeof value!=='string'||typeof transcript!=='string'||!transcript.trim()||transcript.includes('\0')||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>value.length)throw Error('voice_field_changed');
 const text=subject?transcript.replace(/[\r\n]+/g,' '):transcript;
 if(value.length-(end-start)+text.length>max)throw Error('voice_field_limit');
 return {text,value:value.slice(0,start)+text+value.slice(end),caret:start+text.length};
}
export function attachComposeDictation({root,inputs,status,isActive,canStart,onBusy,getIdentity,server,publishableKey,client,en=false,doc=document,begin=startUnifiedDictation}){
 const tr=(hu,english)=>en?english:hu,win=doc.defaultView,buttons=[];
 let current=null,disposed=false,observer=null,gauge=null,meter=null,lastField=null;
 const valid=()=>!disposed&&root.isConnected&&isActive()&&!doc.hidden;
 function report(hu,english){if(!root.isConnected)return;const field=current?.input??lastField;for(const item of buttons){item.note.hidden=item.input!==field;item.note.textContent=item.input===field?tr(hu,english):''}}
 function sync(){for(const {button,input} of buttons){button.disabled=disposed||(current?current.input!==input:!canStart());button.setAttribute('aria-pressed',String(current?.input===input));}}
 function cancel(){if(current){current.cancelled=true;current.turn?.cancel();}}
 function dispose(){if(disposed)return;disposed=true;cancel();observer?.disconnect();gauge?.stop();meter?.remove();doc.removeEventListener('visibilitychange',visibility);win.removeEventListener('pagehide',dispose);win.removeEventListener('storage',storage);doc.removeEventListener('keydown',escape);sync();}
 function visibility(){if(doc.hidden)cancel();}
 function storage(e){if(!e.key||e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785')cancel();}
 function escape(e){if(e.key==='Escape'&&current){e.preventDefault();cancel();}}
 async function toggle(input,key){
  if(current){if(current.input===input){if(current.turn)current.turn.stop();else cancel()}return}
  if(!valid()||!canStart()||input.disabled||input.readOnly)return;
  const initial=input.value,start=input.selectionStart??initial.length,end=input.selectionEnd??start;
  const job={input,turn:null,cancelled:false,identity:null};current=job;lastField=input;const wasReadOnly=input.readOnly;
  input.readOnly=true;onBusy(true);sync();
  report('Mikrofon ellenőrzése… A hangot az OpenAI dolgozza fel. A SHO nem ment hangfelvételt.','Checking microphone… Audio is processed by OpenAI. SHO does not store a recording.');
  const still=()=>valid()&&!job.cancelled&&current===job;
  try{
   job.turn=begin({server,publishableKey,getIdentity:async()=>{job.identity=await getIdentity();return job.identity},isCurrent:id=>still()&&id.owner===job.identity?.owner&&id.profile===job.identity?.profile,
    onState:s=>{if(!still())return;if(s==='recording')report('Hallgatlak… Befejezés: mikrofon.','Listening… Tap the microphone to finish.');if(s==='transcribing')report('Beszéd felismerése…','Transcribing…');}});
   const transcript=await job.turn.finished;
   if(!still())return;
   const last=await getIdentity();
   if(!still()||!last||last.owner!==job.identity?.owner||last.profile!==job.identity?.profile||last.sessionId!==job.identity?.sessionId)return;
   if(input.value!==initial)throw Error('voice_field_changed');
   const result=insertDictation({value:initial,start,end,max:input.maxLength,transcript,subject:key==='subject'});
   input.setRangeText(result.text,start,end,'end');
   input.dispatchEvent(new win.Event('input',{bubbles:true}));
   report('Diktálás kész. Ellenőrizd a szöveget.','Dictation ready. Review the text.');
   void gauge?.refresh(true);
  }catch(e){if(still())report(e?.name==='NotAllowedError'?'Engedélyezd a mikrofont.':e?.message==='voice_credit_denied'?'A kreditvédelem miatt most nem indítható.':e?.message==='voice_field_limit'?'A diktált szöveg túl hosszú.':e?.message==='voice_input_disabled'?'A központi diktálás nem elérhető.':'A diktálás megszakadt. A szöveg változatlan.',e?.name==='NotAllowedError'?'Allow microphone access.':'Dictation unavailable or interrupted. Text unchanged.');}
  finally{input.readOnly=wasReadOnly;if(current===job){current=null;onBusy(false);sync();}if(root.isConnected&&job.cancelled)report('Diktálás megszakítva.','Dictation cancelled.');}
 }
 for(const key of ['subject','body']){
  const input=inputs[key];if(!input)continue;
  const wrap=input.parentElement,button=doc.createElement('button');button.type='button';button.className='co-compose-mic';
  const label=key==='subject'?tr('Tárgy diktálása','Dictate subject'):tr('Üzenet diktálása','Dictate message');
  button.setAttribute('aria-label',label);button.setAttribute('aria-pressed','false');
  button.title=label+' · '+tr('OpenAI beszédfelismerés; nincs SHO hangfelvétel','OpenAI transcription; no SHO recording');
  const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d','M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6');svg.append(path);button.append(svg);
  const slot=doc.createElement('div');slot.className='co-compose-voice-slot';const note=doc.createElement('small');note.className='co-caption co-compose-voice-status';note.setAttribute('role','status');note.hidden=true;wrap.before(slot);slot.append(wrap,button,note);
  button.onclick=()=>void toggle(input,key);buttons.push({button,input,note});
 }
 doc.addEventListener('visibilitychange',visibility);win.addEventListener('pagehide',dispose);win.addEventListener('storage',storage);doc.addEventListener('keydown',escape);
 queueMicrotask(()=>{
  if(!root.isConnected||!isActive()){dispose();return;}
  observer=new win.MutationObserver(()=>{if(!root.isConnected||!isActive())dispose()});
  observer.observe(root.parentElement,{childList:true});
  if(win.SHOCostGauge){meter=doc.createElement('div');meter.className='co-compose-credit-gauge';doc.body.append(meter);gauge=win.SHOCostGauge.attach({client,server,publishableKey,meter});if(!gauge)meter.remove();}
  sync();
 });
 return {sync,cancel,dispose};
}
