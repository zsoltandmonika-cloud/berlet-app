// ==UserScript==
// @name         SHO Smart Home – Reverse Shell
// @namespace    sho.local
// @version      0.1.5
// @description  Golden Standard mobile shell with edge-aligned navigation and native scrolling
// @match        https://home.google.com/*
// @noframes
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-reverse-shell.user.js
// @downloadURL  https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-reverse-shell.user.js
// ==/UserScript==

(() => {
  'use strict';
  if(location.origin!=='https://home.google.com')return;
  const SHO='https://zsoltandmonika-cloud.github.io/berlet-app/sh9/';
  const ID='sho-reverse-shell-dock';
  const pageCss=`
    [data-sho-shell-title="yes"]{font-size:0!important;line-height:1.1!important;color:#f6e5bb!important}
    [data-sho-shell-title="yes"]::before{content:"SHO · HOUSEHOLD";display:block;font:800 10px/1.3 system-ui,sans-serif;letter-spacing:.16em;color:#d4ad72;margin-bottom:5px}
    [data-sho-shell-title="yes"]::after{content:"Okos otthon";display:block;font:650 25px/1.15 system-ui,sans-serif;color:#f6e5bb}
    html[data-sho-home="on"] [data-sho-surface="header"]{background:linear-gradient(120deg,#25251f,#14202d 70%)!important;border-bottom:1px solid #c0a16c60!important}
    html[data-sho-home="on"] [data-sho-room-grid="yes"]{align-items:stretch!important}
    @media(min-width:350px) and (max-width:599px){html[data-sho-home="on"] [data-sho-room-grid="yes"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
  `;
  const dockCss=`
    :host{color-scheme:dark;font:14px/1.2 system-ui,sans-serif}
    *{box-sizing:border-box}
    nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px 8px max(5px,env(safe-area-inset-bottom));background:linear-gradient(145deg,#22262e,#101824);border-top:1px solid #c3a36a;box-shadow:0 -4px 14px #0005;color:#f1d29a}
    a,button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:44px;min-width:0;padding:2px 3px;background:none;color:inherit;border:0;border-radius:8px;font:650 11px/1.2 system-ui,sans-serif;text-decoration:none;cursor:pointer}
    svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
    a:active,button:active{background:#c9a66c20}
    button:focus-visible,a:focus-visible{outline:2px solid #f1d59d;outline-offset:-2px}
  `;
  let dock=null,observer=null,timer=0,reserve=null,heading=null;
  const styled=new WeakSet();
  function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n}
  function sheet(root,css){
    try{const s=new CSSStyleSheet();s.replaceSync(css);root.adoptedStyleSheets=[...root.adoptedStyleSheets,s]}
    catch(_){(root.head||root).append(el('style',css))}
  }
  function markSheet(root){if(!styled.has(root)){sheet(root,pageCss);styled.add(root)}}
  const icons={home:'M3 10 12 3l9 7M5 9v12h14V9M9 21v-7h6v7',house:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7'};
  function item(tag,label,icon){
    const n=el(tag);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',icons[icon]);svg.append(p);n.append(svg,el('span',label));return n;
  }
  // Explicit Android return, limited to the two fixed first-party SHO URLs.
  // Firefox may request confirmation or use the HTTPS fallback.
  function returnHref(url){
    if(!/Android/i.test(navigator.userAgent))return url;
    return 'intent://'+url.slice('https://'.length)+'#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.sec.android.app.sbrowser;S.browser_fallback_url='+encodeURIComponent(url)+';end';
  }
  function make(){
    const node=el('div');node.id=ID;node.setAttribute('data-sho-version','0.1.5');
    for(const [k,v] of Object.entries({all:'initial',position:'fixed',display:'block',bottom:'0px',left:'0px',right:'0px','z-index':'2147483000','pointer-events':'auto','box-sizing':'border-box'}))node.style.setProperty(k,v,'important');
    const shadow=node.attachShadow({mode:'open'});sheet(shadow,dockCss);
    const nav=el('nav');nav.setAttribute('aria-label','SHO navigáció');
    const home=item('a','Főoldal','home');home.href=returnHref(SHO);
    const house=item('a','Háztartás','house');house.href=returnHref(SHO+'lifestyle/');
    const refresh=item('button','Frissítés','refresh');refresh.type='button';refresh.addEventListener('click',()=>location.reload());
    nav.append(home,house,refresh);shadow.append(nav);return node;
  }
  function visible(e){const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'}
  function parent(e){return e.parentElement||e.getRootNode()?.host||null}
  function restore(){
    if(!reserve)return;
    for(const [k,v,priority] of reserve.saved){if(v)reserve.node.style.setProperty(k,v,priority);else reserve.node.style.removeProperty(k)}
    reserve=null;
  }
  function scrollTarget(){
    const tile=document.querySelector('[data-sho-room-grid="yes"],button.on-off-tile,button.slider-LIGHT,[data-sho-surface="card"]');
    for(let n=tile&&parent(tile);n&&n!==document.body&&n!==document.documentElement;n=parent(n)){
      const s=getComputedStyle(n),r=n.getBoundingClientRect();
      if(/^(auto|scroll|overlay)$/.test(s.overflowY)&&r.height>160&&r.width>innerWidth*.45)return n;
    }
    return document.scrollingElement||document.documentElement;
  }
  function setReserve(){
    const target=scrollTarget();
    const root=target===document.scrollingElement||target===document.documentElement||target===document.body;
    const node=root?document.body:target;
    const d=dock.getBoundingClientRect(),h=Math.ceil(d.height);
    if(!h)return;
    if(reserve&&reserve.node!==node)restore();
    if(!reserve){
      const keys=['padding-bottom','scroll-padding-bottom','max-height','box-sizing'];
      reserve={node,saved:keys.map(k=>[k,node.style.getPropertyValue(k),node.style.getPropertyPriority(k)]),
        base:parseFloat(getComputedStyle(node).paddingBottom)||0};
    }
    const set=(k,v)=>{if(node.style.getPropertyValue(k)!==v||node.style.getPropertyPriority(k)!=='important')node.style.setProperty(k,v,'important')};
    set('scroll-padding-bottom',h+8+'px');
    if(root){set('padding-bottom',reserve.base+h+8+'px');return}
    const top=node.getBoundingClientRect().top;
    const available=Math.floor(d.top-top);
    if(available>140){
      set('box-sizing','border-box');set('max-height',available+'px');
      set('padding-bottom',reserve.base+8+'px');
    }else set('padding-bottom',reserve.base+h+8+'px');
  }
  function title(){
    if(heading&&heading.isConnected)return;
    heading=[...document.querySelectorAll('h1,h2,h3,[role="heading"],[data-sho-surface="heading"]')].find(e=>
      /^(devices|eszközök)$/i.test((e.textContent||'').trim())&&e.children.length===0&&visible(e))||null;
    if(heading){markSheet(heading.getRootNode());heading.setAttribute('data-sho-shell-title','yes')}
  }
  // Room pages are a presentation-only enhancement. Never hide, move, clone,
  // or activate native devices. Unknown room structures retain native scrolling.
  let roomState=null;
  function roomBlocks(){
    const gridSelector='[data-sho-room-grid="yes"]';
    const titleSelector='h2,h3,h4,[role="heading"],[data-sho-surface="heading"]';
    const roots=[document];
    for(let i=0;i<roots.length&&i<32;i++){
      for(const e of roots[i].querySelectorAll('*'))if(e.shadowRoot&&e!==dock)roots.push(e.shadowRoot);
    }
    const groups=new Map();
    for(const root of roots){
      for(const grid of root.querySelectorAll(gridSelector)){
        if(!visible(grid)||grid.querySelector(gridSelector))continue;
        for(let p=grid.parentElement,depth=0;p&&depth<5;p=p.parentElement,depth++){
          if(p===document.body||p===document.documentElement||p.matches('button,a,nav,header,[role="button"],[role="dialog"]'))break;
          if(p.querySelectorAll(gridSelector).length!==1)break;
          const labels=[...p.querySelectorAll(titleSelector)].filter(e=>!grid.contains(e)&&visible(e)&&
            !e.closest('button,a,[role="button"]')&&e.textContent.trim().length>0&&e.textContent.trim().length<80&&
            !/^(devices|eszközök|okos otthon)$/i.test(e.textContent.trim()));
          if(labels.length!==1)continue;
          const group=p.parentElement;if(!group||group===document.body||group===document.documentElement)break;
          if(!groups.has(group))groups.set(group,new Set());
          groups.get(group).add(p);break;
        }
      }
    }
    const options=[...groups.entries()].filter(([g,blocks])=>blocks.size>=2&&
      [...g.children].filter(e=>visible(e)&&e.querySelector(gridSelector)).every(e=>blocks.has(e)));
    options.sort((a,b)=>b[1].size-a[1].size);
    return options.length?[...options[0][1]]:[];
  }
  function clearRooms(){
    if(!roomState)return;
    for(const [n,k,value,priority] of roomState.saved){
      if(value)n.style.setProperty(k,value,priority);else n.style.removeProperty(k);
    }
    roomState=null;
  }
  function roomPages(){
    if(!/Android/i.test(navigator.userAgent)&&!(navigator.maxTouchPoints>0&&innerWidth<=1200)){clearRooms();return}
    const blocks=roomBlocks();
    if(blocks.length<2){clearRooms();return}
    let scroller=null;
    for(let n=parent(blocks[0]);n&&n!==document.body&&n!==document.documentElement;n=parent(n)){
      const style=getComputedStyle(n),r=n.getBoundingClientRect();
      if(/^(auto|scroll|overlay)$/.test(style.overflowY)&&r.height>180&&blocks.every(b=>n.contains(b))){scroller=n;break}
    }
    scroller=scroller||document.scrollingElement||document.documentElement;
    const rect=scroller.getBoundingClientRect();
    const top=scroller===document.scrollingElement?Math.max(0,blocks[0].getBoundingClientRect().top+(window.scrollY||0)):Math.max(0,rect.top);
    const available=Math.floor(dock.getBoundingClientRect().top-top-10);
    if(available<220){clearRooms();return}
    if(roomState&&roomState.scroller===scroller&&roomState.blocks.length===blocks.length&&
      roomState.blocks.every((n,i)=>n===blocks[i])&&roomState.available===available)return;
    clearRooms();roomState={scroller,blocks,available,saved:[]};
    function apply(n,k,v){roomState.saved.push([n,k,n.style.getPropertyValue(k),n.style.getPropertyPriority(k)]);n.style.setProperty(k,v,'important')}
    apply(scroller,'scroll-snap-type','y proximity');
    apply(scroller,'scroll-padding-top','8px');
    for(const block of blocks){
      apply(block,'min-height',available+'px');
      apply(block,'box-sizing','border-box');
      apply(block,'scroll-snap-align','start');
      apply(block,'scroll-snap-stop','normal');
    }
  }
  function reconcile(){
    timer=0;if(!document.body)return;
    if(!/\/devices(?:\/|$)/.test(location.pathname)){
      clearRooms();restore();dock?.remove();heading?.removeAttribute('data-sho-shell-title');heading=null;return;
    }
    if(!dock)dock=make();
    if(dock.parentNode!==document.body)document.body.append(dock);
    markSheet(document);title();
    // Do not cover dialogs, account menus or a native full-screen camera.
    const modal=document.fullscreenElement||[...document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]')].find(visible);
    const display=modal?'none':'block';
    if(dock.style.getPropertyValue('display')!==display)dock.style.setProperty('display',display,'important');
    if(modal){clearRooms();restore();return}
    setReserve();roomPages();
  }
  function schedule(){if(!timer)timer=setTimeout(reconcile,180)}
  function start(){
    if(!document.body)return;
    reconcile();
    if(!observer){observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});}
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
  addEventListener('pageshow',start);addEventListener('popstate',schedule);addEventListener('resize',schedule,{passive:true});
  document.addEventListener('fullscreenchange',schedule);window.visualViewport?.addEventListener('resize',schedule,{passive:true});
})();
