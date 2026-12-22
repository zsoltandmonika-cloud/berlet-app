/* Both-profile Android SHO PWA voice launch pilot. No API, microphone or context transfer. */
(function(w,d){
 'use strict';
 function mount(){
  const q=new URLSearchParams(w.location.search);
  if(q.get('lenaVoicePilot')==='0'||q.get('admin')==='1')return;
  if(!/Android/i.test(w.navigator.userAgent||''))return;
  // Match the actual Ask Lena page's active profile. An explicit #z wins
  // over a stale locally stored selection, just as on the existing page.
  let profile=/^#[mz]$/.test(w.location.hash)?w.location.hash.slice(1):null;
  if(!profile)try{profile=w.localStorage.getItem('hh-profile');}catch(_){}
  if(!['z','m'].includes(profile))return;
  // Native HH One already hosts the widget. This launcher is for the PWA.
  if(q.get('sh9native')==='1')return;
  const mic=d.getElementById('mic');
  const field=mic?.closest('.voiceField');
  if(!field||!field.querySelector('#draft')||d.getElementById('hhLenaLivePilot'))return;
  const css=d.createElement('style');css.id='hhLenaLivePilotStyle';
  css.textContent='.voiceField.hh-lena-live-pilot #draft{padding-right:139px!important}.voiceField.hh-lena-live-pilot #hhLenaLivePilot{position:absolute;z-index:4;right:88px;top:50%;transform:translateY(-50%);width:42px;height:42px;min-height:42px!important;padding:0!important;margin:0!important;display:grid;place-items:center;box-sizing:border-box;border:0!important;border-radius:50%;background:transparent!important;color:var(--ql-highlight,#efb6a5);text-decoration:none;box-shadow:none!important}.silver .voiceField.hh-lena-live-pilot #hhLenaLivePilot{color:#e1e4ed}.voiceField.hh-lena-live-pilot #hhLenaLivePilot:focus-visible{outline:2px solid currentColor;outline-offset:-3px}';
  d.head.appendChild(css);
  const a=d.createElement('a');a.id='hhLenaLivePilot';
  a.href='intent://settings?voice=widget#Intent;scheme=healthhubconnect;package=hu.zsoltmonika.healthhubbridge;end';
  a.setAttribute('aria-label','Léna Live · ChatGPT hangwidget megnyitása');
  a.title='Léna Live · megnyitás, majd érintsd meg a ChatGPT hanggombját';
  a.innerHTML='<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4"/></svg>';
  // Use browser's genuine, user-tapped anchor. Never intercept dictation or submit.
  field.classList.add('hh-lena-live-pilot');
  field.insertBefore(a,mic);
 }
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(window,document);
