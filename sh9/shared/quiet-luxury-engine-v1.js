/* Opt-in Quiet Luxury theme. Original is the default. No data writes except theme preference. */
(function(w,d){
'use strict';
const key='sho-quiet-luxury-theme-v1',root=d.documentElement;
function read(){try{return w.localStorage.getItem(key)}catch(_){return null}}
function apply(value,persist=false){
 const theme=value==='quietLuxury'?'quietLuxury':'original';
 if(persist){try{w.localStorage.setItem(key,theme)}catch(_){}}
 if(theme==='quietLuxury')root.dataset.shoQuietLuxury='on';else delete root.dataset.shoQuietLuxury;
 return theme;
}
const requested=new URLSearchParams(w.location.search).get('shoTheme');
apply(requested==='quietLuxury'||requested==='original'?requested:read(),requested==='quietLuxury'||requested==='original');
w.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue)});
w.SHO_QUIET_LUXURY_V1=Object.freeze({setTheme:value=>apply(value,true),getTheme:()=>root.dataset.shoQuietLuxury==='on'?'quietLuxury':'original'});
})(window,document);
