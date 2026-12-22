(function(){
'use strict';
/* HealthHub v1.286 — Ask Léna opens local ChatGPT client / web fallback */

var ANDROID_INTENT='intent://chatgpt.com/#Intent;scheme=https;package=com.openai.chatgpt;S.browser_fallback_url=https%3A%2F%2Fchatgpt.com%2F;end';
var WEB_URL='https://chatgpt.com/';

function isAskLena(el){
  if(!el)return false;
  var text=(el.textContent||'').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return /ask\s+lena/.test(text);
}

function openChatGPT(){
  try{
    var ua=navigator.userAgent||'';
    if(/Android/i.test(ua)){
      window.location.href=ANDROID_INTENT;
      return;
    }
    window.location.href=WEB_URL;
  }catch(e){
    window.location.href=WEB_URL;
  }
}

document.addEventListener('click',function(e){
  var el=e.target&&e.target.closest&&e.target.closest('button,a,[role="button"]');
  // The Premium Home Ask Léna button owns its direct ChatGPT Project route.
  if(el&&el.closest&&el.closest('#home .hhpg-tile[data-key="ask"]'))return;
  // Central Admin owns category selection and settings links, including
  // Ask Léna & Lilli, API key and Voice Bridge. Never intercept them.
  if(el&&el.closest&&el.closest('#hhAdminQuickV748, #hhAskLenaProjectAdminV756, #healthSubContent[data-hh-admin-group], html[data-hh-inline-admin="yes"] #healthSubContent'))return;
  if(!isAskLena(el))return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  if(typeof window.hhOpenLenaSmart299==='function'){
    try{window.hhOpenLenaSmart299();return}catch(err){console.warn('HealthHub v299 handoff fallback',err)}
  }
  openChatGPT();
},true);

window.hhOpenLenaChatGPT286=openChatGPT;
document.documentElement.dataset.healthhubAskLena='1.286';
})();