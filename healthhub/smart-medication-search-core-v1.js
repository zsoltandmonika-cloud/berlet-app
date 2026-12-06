/* Public medication search engine. No profile, no storage, no network on typing. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else root.SHO_MED_SEARCH_V1=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
 function distance(a,b){
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
   const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]!==b[j-1]));
   prev=row;
  }return prev[b.length];
 }
 function index(rows){
  const entries=(Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.name==='string'&&r.name.trim()).map(r=>({record:r,name:norm(r.name),ingredient:norm(r.ingredient),tokens:norm(r.name+' '+(r.ingredient||'')).split(/\s+/)}));
  return function suggest(value,limit=8){
   const q=norm(value);if(q.length<3||q.length>100)return [];
   const numeric=/\d/.test(q);
   const scored=[];
   for(const e of entries){
    let rank=e.name===q?0:e.name.startsWith(q)?1:e.ingredient.startsWith(q)?2:e.name.includes(q)||e.ingredient.includes(q)?3:Infinity;
    if(!numeric&&!Number.isFinite(rank)&&q.length>=4&&!q.includes(' ')){
     if(e.tokens.some(t=>t.length>=4&&[q.length-1,q.length,q.length+1].some(n=>distance(q,t.slice(0,n))<=1)))rank=4;
    }
    if(Number.isFinite(rank))scored.push({record:e.record,rank,fuzzy:rank===4});
   }
   return scored.sort((a,b)=>a.rank-b.rank||a.record.name.localeCompare(b.record.name,'hu')).slice(0,Math.max(1,Math.min(30,limit)));
  };
 }
 function voice(env,options={}){
  const R=env.SpeechRecognition||env.webkitSpeechRecognition;
  if(typeof R!=='function')return {supported:false,stop(){}};
  let active=null;
  return {supported:true,start(){
   if(active)return false;
   try{
    const r=new R();active=r;r.lang=options.language==='en'?'en-US':'hu-HU';
    r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
    r.onresult=e=>{if(active!==r)return;const t=String(e.results?.[0]?.[0]?.transcript||'').trim();if(t)options.onText?.(t)};
    r.onerror=e=>{if(active!==r)return;active=null;options.onError?.(e.error||'recognition-error');options.onEnd?.()};
    r.onend=()=>{if(active===r){active=null;options.onEnd?.()}};
    r.start();return true;
   }catch(e){active=null;options.onError?.(e.name||'recognition-error');return false}
  },stop(){const r=active;active=null;if(r)try{r.abort()}catch(_){} }};
 }
 return {index,voice,norm};
});
