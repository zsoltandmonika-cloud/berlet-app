/* Same Budapest III weather providers, adapter and cache as the SHO launcher.
   No location permission, no background fetch while inactive. */
(function(w,factory){
 'use strict';
 const api=factory(w);
 if(typeof module==='object'&&module.exports)module.exports=factory;
 if(w)w.SHO_QL_WEATHER_V1=api;
})(typeof window==='object'?window:null,function(w){
 'use strict';
 const KEY='sho-weather-budapest-v34',FRESH=3600000,REFRESH=600000,RETRY=60000;
 let inflight=null,lastAttempt=0;
 function valid(x,now=Date.now()){
  const at=Date.parse(x?.at||'');
  return !!x&&Number.isFinite(x.temp)&&x.temp>=-70&&x.temp<=65&&
   Number.isFinite(at)&&at<=now+60000&&now-at<=FRESH&&
   ['MetNet.hu','wttr.in'].includes(x.source);
 }
 function read(now=Date.now()){
  try{const x=JSON.parse(w.localStorage.getItem(KEY)||'null');return valid(x,now)?x:null}catch(_){return null}
 }
 async function request(url){
  const controller=new w.AbortController(),timer=w.setTimeout(()=>controller.abort(),6500);
  try{const res=await w.fetch(url,{signal:controller.signal,cache:'no-store',credentials:'omit'});
   if(!res.ok)throw Error('Weather HTTP '+res.status);return await res.json();
  }finally{w.clearTimeout(timer)}
 }
 function refresh(now=Date.now()){
  if(!w||w.document.hidden||w.document.documentElement.dataset.shoQuietLuxury!=='on'||w.document.documentElement.dataset.sh9Transit==='on')return Promise.resolve(read(now));
  if(inflight)return inflight;
  const cached=read(now);
  if(cached&&now-Date.parse(cached.at)<REFRESH||lastAttempt&&now-lastAttempt<RETRY)return Promise.resolve(cached);
  lastAttempt=now;
  inflight=(async()=>{
   const adapter=w.SH9MetNetWeatherV1;if(!adapter)return read();
   for(const [url,parse] of [
    ['https://www.metnet.hu/api/widget/v1/most?hely=Budapest%20III.',adapter.parseMetnetWeather],
    ['https://wttr.in/Budapest?format=j1',adapter.parseWttrWeather]
   ]){
    if(w.document.hidden||w.document.documentElement.dataset.shoQuietLuxury!=='on'||w.document.documentElement.dataset.sh9Transit==='on')break;
    try{const data=parse(await request(url));if(!valid(data))continue;
     try{w.localStorage.setItem(KEY,JSON.stringify(data))}catch(_){}
     return data;
    }catch(_){}
   }
   return read();
  })().finally(()=>{inflight=null});
  return inflight;
 }
 return Object.freeze({valid,read,refresh,KEY,FRESH,REFRESH});
});
