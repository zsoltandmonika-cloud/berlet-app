/* Opt-in visual preview, no data, navigation, storage or API changes. */
(function(){
  'use strict';
  function mount(){
    const html=document.documentElement;
    if(html.dataset.shoPreviewRequested!=='1')return;
    if(html.dataset.sh9Transit==='on')return;
    const dashboard=document.body.dataset.lpModule==='launcher';
    const travel=!dashboard&&document.querySelectorAll('body > main.st-shell').length===1;
    const sport=!dashboard&&!travel&&document.querySelectorAll('body > main.sport-shell').length===1;
    const kind=dashboard?'dashboard':travel?'module':sport?'module':'workspace';
    const roles=travel?[
      ['body > main.st-shell','shell'],
      ['.st-shell > .st-hero','support'],
      ['.st-shell > .st-world','information'],
      ['.st-shell > .st-grid','controls'],
      ['.st-shell > .st-nav','dock']
    ]:sport?[
      ['body > main.sport-shell','shell'],
      ['.sport-shell > .sport-hero','support'],
      ['.sport-shell > .sport-frame','primary']
    ]:dashboard?[
      ['body > main.shell','shell'],
      ['body > main.shell > .head.hero','support'],
      ['body > main.shell > .info','information'],
      ['body > main.shell > .module-board','controls'],
      ['body > main.shell > nav[data-sh9-golden-bottom-nav="on"]','dock']
    ]:[
      ['body > .shell[data-hh-skin="lena-premium"]','shell'],
      ['body > .shell > main','layout'],
      ['body > .shell > main > .guardian-hero','support'],
      ['body > .shell > main > .map-card','primary'],
      ['#guardianMap','canvas'],
      ['body > .shell > main > #hhTransitPanel','secondary'],
      ['#guardianHHNav','dock']
    ];
    const nodes=roles.map(([selector,role])=>[document.querySelectorAll(selector),role]);
    if(nodes.some(([matches])=>matches.length!==1))return;
    if(nodes.some(([matches])=>matches[0].hasAttribute('data-space-role')))return;
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.media='(min-width:1050px)';
    link.href='/berlet-app/sh9/shared/sho-smart-layout-preview-v1.css?v=2';
    link.id='shoSmartLayoutPreviewCss';
    link.addEventListener('load',()=>{
      nodes.forEach(([matches,role])=>matches[0].dataset.spaceRole=role);
      html.dataset.shoSpace=kind;
      if(travel||sport)html.dataset.shoSpaceModule=travel?'menu':'content';
      if(dashboard)html.dataset.shoDesktop='dashboard';
      // Notify existing map resize listeners; do not touch the map instance.
      if(innerWidth>=1050)requestAnimationFrame(()=>requestAnimationFrame(()=>window.dispatchEvent(new Event('resize'))));
    },{once:true});
    document.head.appendChild(link);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
