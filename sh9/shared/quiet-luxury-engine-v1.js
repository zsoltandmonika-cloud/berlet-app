/* Opt-in Quiet Luxury theme. Original is the default. No data writes except theme preference. */
(function(w,d){
'use strict';
const root=d.documentElement,scope=d.currentScript?.dataset.shoThemeScope||'',family=scope==='familyGuard';
const params=new URLSearchParams(w.location.search),transit=family&&params.get('sh9Transit')==='1';
const key=family?'sho-family-guard-theme-v1':'sho-quiet-luxury-theme-v1';
if(family&&!transit)root.dataset.shoThemeScope=scope;
function read(){try{return w.localStorage.getItem(key)}catch(_){return null}}
function apply(value,persist=false){
 const theme=!transit&&value==='quietLuxury'?'quietLuxury':'original';
 if(persist&&!transit){try{w.localStorage.setItem(key,theme)}catch(_){}}
 if(theme==='quietLuxury')root.dataset.shoQuietLuxury='on';else delete root.dataset.shoQuietLuxury;
 return theme;
}
const requested=family?(params.get('shoFamilyTheme')||params.get('shoTheme')):params.get('shoTheme');
apply(requested==='quietLuxury'||requested==='original'?requested:(read()||(family?'quietLuxury':'original')),requested==='quietLuxury'||requested==='original');
w.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue||(family?'quietLuxury':'original'))});
w.SHO_QUIET_LUXURY_V1=Object.freeze({setTheme:value=>apply(value,true),getTheme:()=>root.dataset.shoQuietLuxury==='on'?'quietLuxury':'original'});
})(window,document);
