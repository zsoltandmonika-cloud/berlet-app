// ==UserScript==
// @name         SHO Smart Home – Reverse Shell
// @namespace    sho.local
// @version      0.1.2
// @description  Independent mobile SHO navigation dock; no Google DOM selector dependency
// @match        https://home.google.com/*
// @noframes
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-reverse-shell.user.js
// @downloadURL  https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-reverse-shell.user.js
// ==/UserScript==

(() => {
  'use strict';
  if(location.origin !== 'https://home.google.com') return;
  const SHO='https://zsoltandmonika-cloud.github.io/berlet-app/sh9/';
  const ID='sho-reverse-shell-dock';
  let dock=null,observer=null;
  const css=`
    :host{color-scheme:dark;font:14px/1.3 system-ui,sans-serif}
    *{box-sizing:border-box}
    nav{display:flex;align-items:center;gap:6px;padding:7px;background:linear-gradient(130deg,#30291f,#111c2a 66%);border:1px solid #c6a66f;border-radius:16px;box-shadow:0 6px 24px #000b;color:#f4e4c4}
    .brand{flex:1;min-width:0;font:800 12px/1.2 system-ui,sans-serif}
    small{display:block;color:#deb978;font-size:9px;letter-spacing:.08em;margin-bottom:3px}
    a,button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:6px;background:#1a2532;color:#f1d29a;border:1px solid #bba06c80;border-radius:10px;font:700 11px/1.1 system-ui,sans-serif;text-decoration:none;cursor:pointer}
    button:focus-visible,a:focus-visible{outline:2px solid #f1d59d;outline-offset:2px}
    .hidden{display:none!important}
    @media(min-width:650px){nav{gap:10px;padding:9px}.brand{font-size:15px}a,button{padding:9px 13px}}
  `;
  function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n}
  function button(label,aria,action){const n=el('button',label);n.type='button';n.setAttribute('aria-label',aria);n.addEventListener('click',action);return n}
  function link(label,url){const n=el('a',label);n.href=url;return n}
  function make(){
    const node=el('div');node.id=ID;node.setAttribute('data-sho-version','0.1.2');
    const set=(k,v)=>node.style.setProperty(k,v,'important');
    for(const [k,v] of Object.entries({all:'initial',position:'fixed',display:'block',bottom:'max(8px, env(safe-area-inset-bottom))',left:'8px',right:'8px','z-index':'2147483000','pointer-events':'auto','box-sizing':'border-box','max-width':'760px',margin:'0 auto'}))set(k,v);
    const shadow=node.attachShadow({mode:'open'});
    try{
      const sheet=new CSSStyleSheet();sheet.replaceSync(css);
      shadow.adoptedStyleSheets=[sheet];
    }catch(_){shadow.append(el('style',css))}
    const nav=el('nav');nav.setAttribute('aria-label','SHO navigáció');
    const brand=el('div');brand.className='brand';brand.append(el('small','SHO · v0.1.2'),document.createTextNode('Okos otthon'));
    const home=link('Főoldal',SHO),house=link('Háztartás',SHO+'lifestyle/');
    const refresh=button('↻','Google Home frissítése',()=>location.reload());
    let collapsed=false;
    const toggle=button('−','Navigáció összecsukása',()=>{
      collapsed=!collapsed;
      for(const n of [brand,home,house,refresh])n.classList.toggle('hidden',collapsed);
      toggle.textContent=collapsed?'SHO': '−';
      toggle.setAttribute('aria-label',collapsed?'SHO navigáció megnyitása':'Navigáció összecsukása');
      toggle.setAttribute('aria-expanded',String(!collapsed));
      set('left',collapsed?'auto':'8px');set('margin',collapsed?'0':'0 auto');
    });
    toggle.setAttribute('aria-expanded','true');
    nav.append(brand,home,house,refresh,toggle);shadow.append(nav);
    return node;
  }
  function ensure(){
    if(!document.body)return;
    const existing=document.getElementById(ID);
    if(existing&&existing!==dock){dock=existing;return}
    if(!dock)dock=make();
    if(dock.parentNode!==document.body)document.body.append(dock);
  }
  function start(){
    if(!document.body)return;
    ensure();
    if(!observer){observer=new MutationObserver(ensure);observer.observe(document.body,{childList:true});}
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
  addEventListener('pageshow',start);
})();
