/* Opt-in visual preview, no data, navigation, storage or API changes. */
(function(){
  'use strict';
  function mount(){
    const html=document.documentElement;
    if(html.dataset.shoPreviewRequested!=='1')return;
    if(html.dataset.sh9Transit==='on')return;
    const dashboard=document.body.dataset.lpModule==='launcher';
    const roles=dashboard?[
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
    link.href='/berlet-app/sh9/shared/sho-smart-layout-preview-v1.css?v=1';
    link.id='shoSmartLayoutPreviewCss';
    link.addEventListener('load',()=>{
      nodes.forEach(([matches,role])=>matches[0].dataset.spaceRole=role);
      html.dataset.shoSpace=dashboard?'dashboard':'workspace';
      if(dashboard)html.dataset.shoDesktop='dashboard';
      // Notify existing map resize listeners; do not touch the map instance.
      if(innerWidth>=1050)requestAnimationFrame(()=>requestAnimationFrame(()=>window.dispatchEvent(new Event('resize'))));
    },{once:true});
    document.head.appendChild(link);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
