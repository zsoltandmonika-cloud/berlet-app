import test from 'node:test';
import assert from 'node:assert/strict';
import {insertDictation,attachNativeDictation} from './mail-native-dictation-v1.mjs';
test('insert at caret and preserve signature, selection and existing text',()=>{
 const signature='\n\nÜdvözlettel,\nAláírás';
 assert.equal(insertDictation(signature,0,0,'  Kedves kollégák!  ',16000).value,'Kedves kollégák!'+signature);
 assert.equal(insertDictation('Hello world',6,11,'team',16000).value,'Hello team');
 assert.equal(insertDictation('Hello',5,5,'again',16000).value,'Hello again');
 assert.equal(insertDictation('abc',3,3,'toolong',4),null);
 assert.equal(insertDictation('abc',0,1,' ',4),null);
});
function fixture({en=false,available=true}={}){
 const win=new EventTarget(),doc=new EventTarget(),root={isConnected:true,ownerDocument:doc};
 Object.assign(win,{Event,setTimeout,clearTimeout});
 doc.defaultView=win;doc.hidden=false;doc.body={};
 let rec=null,live=true,can=true;
 class Speech{constructor(){rec=this}start(){this.started=true}stop(){this.stopped=true}abort(){this.aborted=true}}
 if(available)win.SpeechRecognition=Speech;
 const input=Object.assign(new EventTarget(),{value:'\n\nAláírás',selectionStart:0,selectionEnd:0,readOnly:false,disabled:false,maxLength:16000,setSelectionRange(s,e){this.selectionStart=s;this.selectionEnd=e}});
 const button=Object.assign(new EventTarget(),{attributes:{},setAttribute(k,v){this.attributes[k]=v}});
 const languageButton=Object.assign(new EventTarget(),{attributes:{},setAttribute(k,v){this.attributes[k]=v}});
 const status={textContent:''},busy=[],changes=[];
 input.addEventListener('input',()=>changes.push(input.value));
 const voice=attachNativeDictation({input,button,languageButton,status,root,en,doc,win,isActive:()=>live,canStart:()=>can,onBusy:x=>busy.push(x)});
 return {win,doc,root,input,button,languageButton,status,busy,changes,voice,toggleLanguage:()=>languageButton.dispatchEvent(new Event('click')),get rec(){return rec},setLive:x=>{live=x},setCan:x=>{can=x},click:()=>button.dispatchEvent(new Event('click')),result:text=>rec.onresult?.({results:[Object.assign([{transcript:text}],{isFinal:true})]})};
}
test('native HU speech ends automatically, emits one input event, retains signature',()=>{
 const f=fixture();f.click();assert.equal(f.rec.lang,'hu-HU');assert.equal(f.rec.continuous,false);assert.equal(f.rec.interimResults,false);
 assert.equal(f.input.readOnly,true);assert.equal(f.button.attributes['aria-pressed'],'true');
 f.result('Kedves kollégák!');assert.equal(f.changes.length,0);f.rec.onend();
 assert.equal(f.input.value,'Kedves kollégák!\n\nAláírás');assert.deepEqual(f.busy,[true,false]);assert.equal(f.changes.length,1);assert.equal(f.input.readOnly,false);
});
test('English UI and explicit early stop still wait for final result',()=>{
 const f=fixture({en:true});f.click();assert.equal(f.rec.lang,'en-US');f.click();assert.equal(f.rec.stopped,true);f.result('Hello');f.rec.onend();assert.equal(f.changes.length,1);
});
test('stale profile, navigation and editing cannot insert recognized text',()=>{
 for(const stale of [f=>f.setLive(false),f=>{f.root.isConnected=false},f=>{f.input.value='changed'}]){
  const f=fixture();f.click();f.result('Secret');stale(f);f.rec.onend();assert.equal(f.changes.length,0);assert.equal(f.input.readOnly,false);
 }
});
test('cancel, denial and unsupported browser leave manual text untouched',()=>{
 const f=fixture();f.click();f.result('Secret');const late=f.rec.onend;f.voice.cancel();late();assert.equal(f.rec.aborted,true);assert.equal(f.changes.length,0);
 const denied=fixture();denied.click();denied.rec.onerror({error:'not-allowed'});assert.match(denied.status.textContent,/Engedélyezd/);assert.equal(denied.input.readOnly,false);
 const unsupported=fixture({available:false});assert.equal(unsupported.button.disabled,true);unsupported.click();assert.equal(unsupported.rec,null);
});
test('closed or busy composer cannot begin recognition',()=>{
 const f=fixture();f.setCan(false);f.voice.sync();assert.equal(f.button.disabled,true);f.click();assert.equal(f.rec,null);
});

test('HU/EN switch changes only the next recognition language, never the active run or UI language',()=>{
 const f=fixture();
 assert.equal(f.languageButton.textContent,'HU');
 f.toggleLanguage();assert.equal(f.languageButton.textContent,'EN');
 f.click();assert.equal(f.rec.lang,'en-US');assert.equal(f.languageButton.disabled,true);
 f.toggleLanguage();assert.equal(f.languageButton.textContent,'EN');assert.equal(f.rec.lang,'en-US');
 f.result('Good morning');f.rec.onend();
 assert.equal(f.languageButton.disabled,false);assert.equal(f.status.textContent,'Diktálás kész.');
 f.toggleLanguage();assert.equal(f.languageButton.textContent,'HU');
 f.click();assert.equal(f.rec.lang,'hu-HU');f.result('Jó reggelt!');f.rec.onend();
 assert.equal(f.changes.length,2);
});
test('English UI defaults to EN, manual override does not translate UI; blocked composer cannot toggle',()=>{
 const f=fixture({en:true});assert.equal(f.languageButton.textContent,'EN');
 f.toggleLanguage();assert.equal(f.languageButton.textContent,'HU');f.click();assert.equal(f.rec.lang,'hu-HU');
 f.rec.onend();assert.equal(f.status.textContent,'No text to insert.');
 f.setCan(false);f.voice.sync();assert.equal(f.languageButton.disabled,true);f.toggleLanguage();assert.equal(f.languageButton.textContent,'HU');
 const unsupported=fixture({available:false});assert.equal(unsupported.languageButton.disabled,true);unsupported.toggleLanguage();assert.equal(unsupported.languageButton.textContent,'HU');
 const stale=fixture();stale.setLive(false);stale.toggleLanguage();assert.equal(stale.languageButton.textContent,'HU');
});
