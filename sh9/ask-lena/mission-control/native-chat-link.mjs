// CR-022 interim navigation only. Never fetch, embed or send messages to ChatGPT.
// Owner configures the destination locally; no private project ID in source.
const key='sho-mc-native-chat-link-v1';
export function normalizeChatLink(value){
 if(typeof value!=='string'||value.length>512)return null;
 const v=value.trim();
 return /^https:\/\/chatgpt\.com\/(?:g\/g-p-[a-zA-Z0-9_-]+\/(?:project|c\/[a-zA-Z0-9_-]+)|c\/[a-zA-Z0-9_-]+)\/?$/.test(v)?v.replace(/\/$/,''):null;
}
const copy={
 title:['ChatGPT · Mission Control','ChatGPT · Mission Control'],
 note:['Ugyanazt a privát ChatGPT projektet vagy beszélgetést nyitja meg. Az üzeneteket ott küldheted el; itt nincs automatikus chat-szinkron.','Opens the same private ChatGPT project or conversation. Send messages there; automatic chat sync is unavailable here.'],
 label:['Privát projekt- vagy beszélgetéslink','Private project or conversation link'],
 save:['Mentés ezen az eszközön','Save on this device'],
 open:['Mission Control chat megnyitása','Open Mission Control chat'],
 clear:['Link törlése','Clear link'],
 missing:['Nincs beállítva. Illeszd be a meglévő Mission Control chat linkjét.','Not configured. Paste the existing Mission Control chat link.'],
 saved:['A link ezen a böngészőn mentve. A ChatGPT saját bejelentkezése és jogosultsága szükséges.','Link saved in this browser. ChatGPT sign-in and access are required.'],
 invalid:['Érvényes, közvetlen chatgpt.com projekt- vagy beszélgetéslink szükséges.','Enter a valid direct chatgpt.com project or conversation link.'],
 storage:['A böngésző nem engedi a helyi mentést.','This browser does not allow local saving.']
};
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const input=$('mc-chat-url'),open=$('mc-chat-open'),status=$('mc-chat-state');
 if(input&&open&&status){
  const tr=k=>copy[k][document.documentElement.lang==='en'?1:0];
  let link=null,message='missing';
  try{link=normalizeChatLink(localStorage.getItem(key));if(link)message='saved'}catch{message='storage'}
  function render(){
   document.querySelectorAll('[data-mc-chat]').forEach(el=>{el.textContent=tr(el.dataset.mcChat)});
   open.hidden=!link;
   if(link)open.href=link;else open.removeAttribute('href');
   $('mc-chat-clear').disabled=!link;status.textContent=tr(message);
  }
  $('mc-chat-save').addEventListener('click',()=>{
   const value=normalizeChatLink(input.value);
   if(!value){message='invalid';render();return}
   try{localStorage.setItem(key,value);link=value;input.value='';message='saved'}catch{message='storage'}
   render();
  });
  $('mc-chat-clear').addEventListener('click',()=>{
   try{localStorage.removeItem(key);link=null;input.value='';message='missing'}catch{message='storage'}
   render();
  });
  $('language')?.addEventListener('change',()=>queueMicrotask(render));
  render();
 }
}
