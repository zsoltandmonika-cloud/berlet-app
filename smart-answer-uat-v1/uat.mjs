import {attachReplyDialog} from './mail-reply-dialog.mjs';
const $=id=>document.getElementById(id);
let profile='z',en=false,controller=null;
const cfg=Object.freeze({mailWriteEnabled:true,mailAssistedReplyEnabled:true,mailAssistedReplyZsoltAccepted:true,mailAssistedReplyMonikaOptIn:true});
const tr=(hu,english)=>en?english:hu;
const cases={
 agenda:{hu:'El tudnád küldeni a találkozó napirendjét?',en:'Could you send the meeting agenda?',subject:'Agenda'},
 invite:{hu:'Meghívunk egy szakmai egyeztetésre. Kérjük, jelezd, hogy megfelelő-e a hétfő.',en:'We invite you to a meeting. Please let us know if Monday works.',subject:'Invitation'},
 busy:{hu:'Elküldenéd a napirendet?',en:'Could you send the agenda?',subject:'Busy test'},
 invalid:{hu:'Elküldenéd a napirendet?',en:'Could you send the agenda?',subject:'Validation test'}
};
function render(){
 controller?.abort();controller=new AbortController();
 document.documentElement.dataset.owner=profile;document.documentElement.lang=en?'en':'hu';
 $('theme').textContent=profile==='z'?'Zsolt':'Mónika';$('language').textContent=en?'EN':'HU';
 $('notice').textContent=tr('Elkülönített UAT · szintetikus levelek, szimulált AI-válaszok. Nincs bejelentkezés, levélküldés vagy fizetős AI-hívás. Ne írj be személyes adatot. A diktálást a böngésző szolgáltatója kezelheti.','Isolated UAT · synthetic mail and simulated AI drafts. No sign-in, mail sending or paid AI calls. Do not enter personal data. Browser dictation may use its speech provider.');
 $('caseLabel').textContent=tr('Teszthelyzet','Scenario');$('reset').textContent=tr('Új teszt','Reset test');
 $('footer').textContent=tr('Teszt: készítés → finomítás → szerkesztés → beillesztés → szimulált manuális küldés. Valódi levél nem változik.','Test: generate → refine → edit → insert → simulated manual send. No real mail changes.');
 const which=$('scenario').value, fixture=cases[which],message=fixture[en?'en':'hu'];
 $('from').textContent='Test Team · fixture@example.test';$('subject').textContent=fixture.subject;$('message').textContent=message;
 $('status').textContent=tr('Teszt készen áll.','Ready for testing.');
 const root=$('root');root.replaceChildren();
 const form=document.createElement('form'),label=document.createElement('label'),body=document.createElement('textarea'),send=document.createElement('button');
 label.textContent=tr('Válasz szerkesztése (minta)','Reply composer (fixture)');body.name='body';body.value='';body.placeholder=tr('Szerkeszthető válasz…','Editable reply…');label.append(body);
 send.type='submit';send.textContent=tr('Küldés szimulálása','Simulate send');send.disabled=true;
 body.oninput=()=>{send.disabled=!body.value.trim()};
 form.append(label,send);root.append(form);
 form.onsubmit=e=>{e.preventDefault();if(!body.value.trim())return;$('status').textContent=tr('Siker: szimulált manuális küldés. Nem ment ki levél.','Success: simulated manual send. No mail was sent.');send.disabled=true};
 const scope={profile,ownerId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',provider:'outlook',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',folder:'inbox',messageId:'synthetic-message',sender:'sender@example.test',targets:['fixture@example.test']};
 const smartAnswer=async(_scope,r,_deadline,signal)=>{
  await new Promise((resolve,reject)=>{const t=setTimeout(resolve,350);signal.addEventListener('abort',()=>{clearTimeout(t);reject(Error('cancelled'))},{once:true})});
  if(signal.aborted)throw Error('cancelled');if(which==='busy')throw Error('busy');
  const hu=r.language==='hu'||r.language==='auto'&&!en;
  let draft=r.operation==='refine'?(hu?'Köszönöm szépen! Elküldenéd kérlek a találkozó napirendjét?':'Many thanks! Could you share the meeting agenda?'):(hu?'Köszönöm! Elküldenéd kérlek a találkozó napirendjét?':'Thank you! Could you share the meeting agenda?');
  if(which==='invalid')draft=hu?'Holnap utalok 500000 forintot.':'I will transfer 500000 tomorrow.';
  return {version:r.version,requestId:r.requestId,draft,missingFacts:['details']};
 };
 attachReplyDialog({root,canEdit:()=>!controller.signal.aborted,insert(value){if(body.value.includes(value))return 'duplicate';body.value=value+(body.value?'\n\n'+body.value:'');send.disabled=false;$('status').textContent=tr('Beillesztve. Még nem küldted el.','Inserted. Not sent.');return 'inserted'},config:cfg,currentBinding:()=>scope,message:{body:message,bodyFormat:'text',bodyTruncated:false},signal:controller.signal,en,smartAnswer});
}
$('theme').onclick=()=>{profile=profile==='z'?'m':'z';render()};$('language').onclick=()=>{en=!en;render()};$('scenario').onchange=render;$('reset').onclick=render;render();
