import {makeRequest,checkResponse} from '../smart-answer-uat-v1/mail-assisted-reply-v1.mjs';
const $=id=>document.getElementById(id);
const fixtures={hu:{requestId:'22222222-2222-4222-8222-222222222222',message:'Egyeztethetjük a találkozó napirendjét?',instruction:'Köszönd meg, és kérd el a napirendet.',language:'hu',tone:'neutral',length:'brief'},en:{requestId:'11111111-1111-4111-8111-111111111111',message:'Could you share the meeting agenda?',instruction:'Thank them and ask for the agenda.',language:'en',tone:'neutral',length:'brief'}};
const cfg=window.HH_CENTRAL_VAULT;
const expected='https://vhsrupphzcjkdrusonzh.supabase.co';
let client=null,language='hu',running=false;const attempted=new Set();
if(cfg?.enabled&&cfg.supabaseUrl===expected&&window.supabase?.createClient)client=window.supabase.createClient(expected,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
function sync(){ $('generate').disabled=running||attempted.has(language)||!client;$('hu').disabled=running;$('en').disabled=running;}
function pick(lang){language=lang;$('message').textContent=fixtures[lang].message;$('instruction').textContent=fixtures[lang].instruction;$('result').hidden=$('composer').hidden=true;$('draft').value=$('body').value='';$('status').textContent=attempted.has(lang)?'Ezt a tesztet már elindítottad.':'Indítsd csak akkor, ha az Ask Léna 2 nem dolgozik.';sync()}
$('hu').onclick=()=>pick('hu');$('en').onclick=()=>pick('en');
$('generate').onclick=async()=>{
 if(running||attempted.has(language)||!client)return;
 const lang=language;running=true;sync();$('status').textContent='SHO-munkamenet ellenőrzése…';
 try{
  const {data,error}=await client.auth.getSession();const token=data?.session?.access_token;
  if(error||!token){$('status').textContent='Nincs aktív SHO-bejelentkezés ebben a böngészőben. Jelentkezz be a megszokott SHO felületen, majd nyisd meg újra ezt az oldalt.';return}
  const verified=await client.auth.getUser(token);if(verified.error||!verified.data?.user?.id){$('status').textContent='A munkamenet nem érvényes. Nyisd meg a SHO-t újra.';return}
  attempted.add(lang);$('status').textContent='Valódi AI-generálás folyamatban…';
  const r=await fetch(expected+'/functions/v1/sho-lena-smart-reply-mobile-uat-v1',{method:'POST',headers:{apikey:cfg.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'generate',language:lang}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(55000)});
  const d=await r.json();
  if(!r.ok||d?.ok!==true){const allowed=['already_used_or_busy','validation_failed','not_ready','login','expired','provider_unknown','accounting_unknown','reserve_denied','stopped_no_retry'];$('status').textContent='Teszt megállt: '+(allowed.includes(d?.code)?d.code:'HTTP '+r.status)+'. Nincs újrapróbálkozás.';return}
  if(d.syntheticOnly!==true||d.model!=='gpt-6-luna'||d.language!==lang||!Number.isSafeInteger(d.actualNano)||d.actualNano<0)throw Error('invalid');
  const last=await client.auth.getSession();if(last.data?.session?.user?.id!==data.session.user?.id||last.data?.session?.access_token!==token)throw Error('session');
  const checked=checkResponse(d.response,makeRequest(fixtures[lang]));
  $('draft').value=checked.draft;$('meta').textContent='Valódi '+d.model+' · elszámolt költség: $'+(d.actualNano/1e9).toFixed(9);
  $('result').hidden=false;$('status').textContent='Valódi AI-válasz: Lilli ellenőrzésén átment.';
 }catch{$('status').textContent='A teszt nem igazolható. Nem indul automatikus ismétlés.'}finally{running=false;sync()}
};
$('insert').onclick=()=>{const text=$('draft').value.trim();if(!text||text.length>6000)return;$('body').value=text;$('composer').hidden=false;$('status').textContent='Beillesztve a helyi mintatervezetbe.'};
$('send').onclick=()=>{$('status').textContent='Siker: szimulált manuális küldés. Valódi levél nem ment ki.'};
pick('hu');
