import {makeRequest,checkResponse,reviewPreview} from '../smart-answer-uat-v1/mail-assisted-reply-v1.mjs';
const $=id=>document.getElementById(id),fixtures={hu:'Egyeztethetjük a találkozó napirendjét?',en:'Could you share the meeting agenda?'},defaults={hu:'Köszönd meg, és kérd el a napirendet.',en:'Thank them and ask for the agenda.'};
const cfg=window.HH_CENTRAL_VAULT,expected='https://vhsrupphzcjkdrusonzh.supabase.co';let client=null,running=false,generated=false,refined=false,requestUsed=null,attempted=new Set();
if(cfg?.enabled&&cfg.supabaseUrl===expected&&window.supabase?.createClient)client=window.supabase.createClient(expected,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
function sync(){const allowed=!!client&&$('consent').checked&&!!$('instruction').value.trim()&&!running;$('generate').disabled=!allowed||attempted.has('generate');$('refine').disabled=!allowed||!generated||attempted.has('refine')||!$('draft').value.trim();$('language').disabled=running||attempted.size>0;$('instruction').disabled=$('draft').disabled=$('consent').disabled=running;$('insert').disabled=running||!requestUsed;}
function pick(){const l=$('language').value;$('message').textContent=fixtures[l];$('instruction').value=defaults[l];sync()}
$('language').onchange=pick;$('consent').onchange=$('instruction').oninput=$('draft').oninput=sync;
async function run(action){
 if(running||attempted.has(action)||!client||!$('consent').checked||action==='refine'&&!generated)return;
 const lang=$('language').value,instruction=$('instruction').value.trim(),preview=action==='refine'?$('draft').value.trim():null,requestId=crypto.randomUUID();
 let request;try{request=makeRequest({requestId,message:fixtures[lang],instruction,language:lang,tone:'neutral',length:'brief',preview})}catch{$('status').textContent='Nem megfelelő utasítás vagy minta.';return}
 running=true;sync();$('status').textContent='SHO-munkamenet ellenőrzése…';
 try{
 const {data,error}=await client.auth.getSession();const token=data?.session?.access_token;if(error||!token){$('status').textContent='Nyisd meg a megszokott SHO felületet, jelentkezz be, majd térj vissza.';return}
 const verified=await client.auth.getUser(token);if(verified.error||!verified.data?.user?.id)throw Error('session');
 attempted.add(action);$('status').textContent='Valódi AI-generálás…';
 const r=await fetch(expected+'/functions/v1/sho-lena-smart-reply-mobile-custom-v1',{method:'POST',headers:{apikey:cfg.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,language:lang,instruction,preview,requestId}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(55000)});
 const d=await r.json();if(!r.ok||d?.ok!==true){$('status').textContent='Teszt megállt (HTTP '+r.status+'). Nincs automatikus ismétlés.';return}
 if(d.syntheticOnly!==true||d.model!=='gpt-6-luna'||d.language!==lang||!Number.isSafeInteger(d.actualNano)||d.actualNano<0)throw Error('invalid');
 const last=await client.auth.getSession();if(last.data?.session?.access_token!==token)throw Error('session');
 const checked=checkResponse(d.response,request);requestUsed=request;generated=true;refined=action==='refine';
 $('draft').value=checked.draft;$('meta').textContent='Valódi '+d.model+' · $'+(d.actualNano/1e9).toFixed(9);$('result').hidden=false;$('status').textContent=refined?'Finomítás sikeres.':'Készítés sikeres. Írj új utasítást a finomításhoz.';
 }catch{$('status').textContent='A teszt nem igazolható. Nincs automatikus ismétlés.'}finally{running=false;sync()}
}
$('generate').onclick=()=>run('generate');$('refine').onclick=()=>run('refine');
$('insert').onclick=()=>{try{const t=$('draft').value.trim();const review=reviewPreview(t,requestUsed.untrusted.message,requestUsed.instruction);if(review.confirmation){$('status').textContent='Vállalás külön ellenőrzést igényel. Ennél a mintatesztnél nem illeszthető be.';return}$('body').value=t;$('composer').hidden=false;$('status').textContent='Beillesztve a helyi mintába.'}catch{$('status').textContent='A szerkesztett szöveg nem ment át az ellenőrzésen.'}};
$('send').onclick=()=>{$('status').textContent='Siker: szimulált manuális küldés. Valódi levél nem ment ki.'};pick();
