// ==UserScript==
// @name         SHO Smart Home – Reverse Shell
// @namespace    sho.local
// @version      0.1.0
// @description  Local SHO navigation on Google Home; companion to Golden Mobile Pilot
// @match        https://home.google.com/*
// @noframes
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-reverse-shell.user.js
// @downloadURL  https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-reverse-shell.user.js
// ==/UserScript==

(() => {
  'use strict';
  if (location.origin !== 'https://home.google.com' ||
      !(/Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 0 && innerWidth <= 1200))) return;
  const SHO = 'https://zsoltandmonika-cloud.github.io/berlet-app/sh9/';
  const ID = 'sho-reverse-shell';
  const theme = `
    :host{display:block;flex:0 0 auto;grid-column:1/-1;min-width:0;width:100%;box-sizing:border-box;color:#f5e9d1;font:14px/1.35 system-ui,sans-serif}
    *{box-sizing:border-box}
    nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;background:linear-gradient(120deg,#29251f,#13212e 72%);border:1px solid #c8a46c66;border-radius:13px;margin:6px 0 10px;box-shadow:0 4px 12px #0005}
    .title{flex:1;min-width:0;font-size:15px;font-weight:750;letter-spacing:.015em}
    small{display:block;color:#dbb978;font-size:9px;letter-spacing:.12em;font-weight:800}
    a,button{display:flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:6px 10px;background:#17212d;color:#efd09a;border:1px solid #bba06c66;border-radius:10px;font:700 12px system-ui,sans-serif;text-decoration:none;cursor:pointer}
    a:focus-visible,button:focus-visible{outline:2px solid #f1d59d;outline-offset:2px}
    .bottom{justify-content:center;margin:10px 0 6px}
    .bottom a,.bottom button{flex:1}
    @media(min-width:650px){nav{padding:10px 16px}.title{font-size:18px}}
  `;
  let timer=0, host=null, foot=null;
  function element(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e}
  function link(label,url){const a=element('a',label);a.href=url;return a}
  function mount(part){
    const box=document.createElement('sho-shell-'+part);
    box.id=ID+'-'+part;
    const root=box.attachShadow({mode:'closed'});
    const style=element('style',theme);
    const nav=element('nav');nav.setAttribute('aria-label','SHO navigáció');
    if(part==='top'){
      const back=link('‹',SHO+'lifestyle/');back.setAttribute('aria-label','Háztartás');
      const title=element('div');title.className='title';title.append(element('small','SHO · HOUSEHOLD'),document.createTextNode('Okos otthon'));
      const home=link('Főoldal',SHO);
      nav.append(back,title,home);
    }else{
      nav.className='bottom';
      const refresh=element('button','↻ Frissítés');refresh.type='button';refresh.addEventListener('click',()=>location.reload());
      nav.append(link('Főoldal',SHO),link('Háztartás',SHO+'lifestyle/'),refresh);
    }
    root.append(style,nav);return box;
  }
  function reconcile(){
    timer=0;
    if(!/\/devices(?:\/|$)/.test(location.pathname)){
      host?.remove();foot?.remove();return;
    }
    // Only insert in a visible, normal-flow main container that actually contains a native device tile.
    // Unknown or unsupported layouts are intentionally left untouched.
    const mains=[...document.querySelectorAll('main,[role="main"],[data-sho-surface="shell"]')];
    const main=mains.find(e=>{
      if(!e.querySelector('button.on-off-tile,button.slider-LIGHT,[role="button"].on-off-tile'))return false;
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return r.width>0&&r.height>0&&(s.display==='block'||s.display==='flow-root'||(s.display==='flex'&&s.flexDirection==='column'));
    });
    if(!main){host?.remove();foot?.remove();return}
    if(!host)host=mount('top');
    if(!foot)foot=mount('bottom');
    if(host.parentNode!==main)main.prepend(host);
    if(foot.parentNode!==main)main.append(foot);
  }
  function schedule(){if(!timer)timer=setTimeout(reconcile,150)}
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});
  addEventListener('pageshow',schedule);addEventListener('popstate',schedule);addEventListener('resize',schedule,{passive:true});schedule();
})();
