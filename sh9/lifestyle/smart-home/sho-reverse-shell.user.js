// ==UserScript==
// @name         SHO Smart Home – Reverse Shell
// @namespace    sho.local
// @version      0.1.1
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
      const refresh=element('button','↻');refresh.type='button';refresh.setAttribute('aria-label','Frissítés');refresh.addEventListener('click',()=>location.reload());
      nav.append(back,title,home,refresh);
    }else{
      nav.className='bottom';
      const refresh=element('button','↻ Frissítés');refresh.type='button';refresh.addEventListener('click',()=>location.reload());
      nav.append(link('Főoldal',SHO),link('Háztartás',SHO+'lifestyle/'),refresh);
    }
    root.append(style,nav);return box;
  }
  const visible=e=>{
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';
  };
  const flow=e=>{
    const s=getComputedStyle(e);
    return visible(e)&&(s.display==='block'||s.display==='flow-root'||s.display==='grid'||
      (s.display==='flex'&&s.flexDirection==='column'));
  };
  function heading(){
    const label=e=>/^(devices|eszközök)$/i.test((e.textContent||'').trim());
    const candidates=[...document.querySelectorAll('h1,h2,h3,[role="heading"],div,span,p')].filter(e=>
      label(e)&&visible(e)&&![...e.children].some(c=>label(c))&&!e.closest('button,a,[role="button"],nav,#sho-reverse-shell-top,#sho-reverse-shell-bottom'));
    candidates.sort((a,b)=>parseFloat(getComputedStyle(b).fontSize)-parseFloat(getComputedStyle(a).fontSize));
    return candidates.find(e=>parseFloat(getComputedStyle(e).fontSize)>=18)||null;
  }
  function directChild(parent,node){
    while(node&&node.parentElement!==parent)node=node.parentElement;
    return node;
  }
  function reconcile(){
    timer=0;
    if(!/\/devices(?:\/|$)/.test(location.pathname)){
      host?.remove();foot?.remove();return;
    }
    const tiles=[...document.querySelectorAll('.on-off-tile,.slider-LIGHT')].filter(visible);
    if(!tiles.length){host?.remove();foot?.remove();return}
    const title=heading();
    // Real Google Home mobile DOM is not guaranteed to expose a semantic main.
    // Prefer a title + tile common container; keep all Google controls intact.
    let main=null,anchor=null;
    if(title){
      for(let p=title.parentElement;p&&p!==document.body&&p!==document.documentElement;p=p.parentElement){
        if(p.contains(tiles[0])&&p.contains(tiles[tiles.length-1])&&flow(p)){
          const child=directChild(p,title);
          if(child&&!child.contains(tiles[0])){main=p;anchor=child;break}
        }
      }
    }
    if(!main){
      main=[...document.querySelectorAll('main,[role="main"]')].find(e=>e.contains(tiles[0])&&e.contains(tiles[tiles.length-1])&&flow(e))||null;
      anchor=main&&title&&main.contains(title)?directChild(main,title):null;
    }
    if(main){
      if(!host)host=mount('top');
      if(!foot)foot=mount('bottom');
      if(host.parentNode!==main||(anchor&&host.nextElementSibling!==anchor)){
        if(anchor)main.insertBefore(host,anchor);else main.prepend(host);
      }
      if(foot.parentNode!==main||main.lastElementChild!==foot)main.append(foot);
      return;
    }
    // Safe fallback: add navigation near the real Devices title, without
    // inserting into a tile or overlaying any native controls.
    foot?.remove();
    if(title){
      let branch=title,p=title.parentElement;
      while(p&&p!==document.body&&p!==document.documentElement){
        if(flow(p)&&!p.closest('button,a,[role="button"],nav')){
          if(!host)host=mount('top');
          if(host.parentNode!==p||host.nextElementSibling!==branch)p.insertBefore(host,branch);
          return;
        }
        branch=p;p=p.parentElement;
      }
    }
    host?.remove();
  }
  function schedule(){if(!timer)timer=setTimeout(reconcile,150)}
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});
  addEventListener('pageshow',schedule);addEventListener('popstate',schedule);addEventListener('resize',schedule,{passive:true});schedule();
})();
