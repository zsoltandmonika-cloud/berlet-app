(function(){
'use strict';
/* HealthHub v312.1 · public morning environmental report + opt-in private, on-device notes.
   Not an LLM-generated medical assessment. No private health data leaves the device. */
var PAGE='hhDailyHealth312',STRIP='hhDailyHealthStrip312',STYLES='hhDailyHealthStyle312';
var SETTINGS='hh-daily-health-312-preferences',ARCHIVE='hh-daily-health-312-archive';
var REPORT='./data/daily-health-public.json';
var AI_REPORT='./data/daily-health-ai-public.json';
var current=null,aiCurrent=null,loading=null,observer=null;
var WARN={watch:1,elevated:2,high:3};
function el(id){return document.getElementById(id)}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function day(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function fresh(when,hours){var x=Date.parse(when||'');return Number.isFinite(x)&&Math.abs(Date.now()-x)<hours*3600000}
function num(v){if(v===null||v===undefined||v===''||typeof v==='boolean')return null;var n=Number(v);return isFinite(n)?n:null}
function fmt(v,dec,suffix){var n=num(v);return n==null?'—':n.toFixed(dec||0)+(suffix||'')}
function read(key,fallback){try{var x=JSON.parse(localStorage.getItem(key)||'null');return x||fallback}catch(e){return fallback}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch(e){console.warn('Daily Health local cache unavailable',e)}}
function prefs(){var p=read(SETTINGS,{});return {allergy:!!p.allergy,allergyName:String(p.allergyName||'').slice(0,60),headache:!!p.headache}}
function safePollen(p){
 if(!p||typeof p!=='object')return {available:false};
 if('dominant' in p)return {available:!!p.available,name:p.dominant,level:num(p.level),value:num(p.countGrainsM3)};
 if('name' in p)return {available:!!p.available,name:p.name,level:num(p.level),value:num(p.value)};
 var names={alder:'Éger',birch:'Nyír',grass:'Fűfélék',mugwort:'Üröm',olive:'Olajfa',ragweed:'Parlagfű'};
 var all=Object.keys(names).map(function(k){
  var value=num(p[k]),tree=['alder','birch','olive'].indexOf(k)!==-1;
  var risk=value==null?null:value<=10?0:value<=(tree?100:30)?1:value<=(tree?500:100)?2:3;
  return {key:k,name:names[k],value:value,level:risk};
 }).filter(function(o){return o.value!==null});
 if(!all.length)return {available:false};
 // Pick the highest *risk* first, not the largest raw grain count.
 all.sort(function(a,b){return b.level-a.level||b.value-a.value});
 var best=all[0];
 return {available:true,name:best.name,value:best.value,level:best.level};
}
function publicSnap(x){
 return x&&x.schema==='healthhub.daily-health-public/1'&&x.date===day()&&x.weather&&x.air?x:null;
}
function liveSnap(){
 var env=null,inf=null;
 try{env=window.HH_ENVIRONMENT_V1&&window.HH_ENVIRONMENT_V1.getCurrent()}catch(e){}
 try{inf=window.HH_INFECTION_WATCH_V1&&window.HH_INFECTION_WATCH_V1.get()}catch(e){}
 var ok=env&&fresh(env.fetchedAt,3);
 var w=ok?{available:true,observedAt:env.observedAt||env.fetchedAt,
  temperature:num(env.current&&env.current.temperature),
  apparentTemperature:num(env.current&&env.current.apparentTemperature),
  daytimeMaxFeelsLike:num(env.current&&env.current.apparentTemperature),
  uvMax:num(env.current&&env.current.uvIndex),
  pressureHpa:num(env.current&&env.current.pressureMsl),
  pressureChange6h:num(env.pressureDelta&&env.pressureDelta.h6),
  windGust:num(env.current&&env.current.windGust)}:{available:false};
 var a=ok&&env.airQuality?{available:true,observedAt:env.airObservedAt||env.observedAt,
  aqi:num(env.airQuality.europeanAqi),pollen:safePollen(env.pollen)}:{available:false};
 var infection={available:false,stale:true};
 if(inf&&inf.periodEnd){
  var age=Date.now()-Date.parse(inf.periodEnd+'T12:00:00');
  infection={available:true,stale:!isFinite(age)||age>21*86400000,sourceWeek:inf.sourceWeek,
   periodEnd:inf.periodEnd,sourceStatus:inf.sourceStatus||{},signals:(inf.items||[]).filter(function(i){var a=Date.now()-Date.parse((i.periodEnd||inf.periodEnd)+'T12:00:00');return isFinite(a)&&a>=0&&a<=21*86400000&&!i.stale&&WARN[i.level]})};
 }
 return {weather:w,air:a,infection:infection};
}
function context(){
 var live=liveSnap();
 var pub=publicSnap(current);
 var result={schema:'healthhub.daily-health/1',date:day(),location:'Budapest',
   weather:pub&&pub.weather||{available:false},
   air:pub&&pub.air||{available:false},
   infection:pub&&pub.infection||{available:false,stale:true},
   generatedAt:pub&&pub.generatedAt||null,source:pub?'Reggeli nyilvános pillanatkép':'Helyi adatok'};
 // Use more recent environmental reading, but never silently use an outdated cache.
 if(live.weather.available){
  result.weather=Object.assign({},result.weather,live.weather);
  // A mostani hőérzet/UV nem helyettesítheti a reggeli teljes napi MAXIMUM-előrejelzést.
  if(pub&&pub.weather&&pub.weather.available){
   var forecastFeel=num(pub.weather.daytimeMaxFeelsLike),observedFeel=num(live.weather.apparentTemperature);
   if(forecastFeel!=null)result.weather.daytimeMaxFeelsLike=observedFeel!=null?Math.max(forecastFeel,observedFeel):forecastFeel;
   var forecastUv=num(pub.weather.uvMax),observedUv=num(live.weather.uvMax);
   if(forecastUv!=null)result.weather.uvMax=observedUv!=null?Math.max(forecastUv,observedUv):forecastUv;
  }
  result.source='Reggeli előrejelzés + friss környezeti mérés + NNGYK';
 }
 if(live.air.available)result.air=live.air;
 if(live.infection.available&&(!result.infection.available||live.infection.periodEnd>=result.infection.periodEnd))result.infection=live.infection;
 return result;
}
function alert(key,level,title,body){return {key:key,level:level,title:title,body:body}}
function infectionNotice(i){
 if(!i||!i.available||i.stale||!Array.isArray(i.signals))return null;
 var active=i.signals.filter(function(s){return s&&typeof s.name==='string'&&['watch','elevated','high'].includes(s.level)&&!s.stale});
 if(!active.length)return null;
 active.sort(function(a,b){return (WARN[b.level]||0)-(WARN[a.level]||0)});
 var week=/^20\d{2}\. \d{1,2}\. hét$/.test(i.sourceWeek||'')?i.sourceWeek:'Legutóbbi heti jelentés';
 var lines=active.slice(0,4).map(function(s){
  var label=typeof s.label==='string'&&s.label.trim()?s.label.trim(): 'Kiemelt heti jelzés';
  return s.name+': '+label.charAt(0).toLocaleLowerCase('hu-HU')+label.slice(1);
 });
 var partial=i.sourceStatus&&Object.values(i.sourceStatus).some(function(s){return s.state!=='verified'});
 return alert('infection','watch','🦠 NNGYK · '+week,lines.join('; ')+'.'+(partial?' Részleges forráslefedettség.':'')+' A szennyvízjelzés nem fertőzésszám; ez nem egyéni kockázatbecslés.');
}
function interpret(x){
 var out=[],w=x.weather||{},a=x.air||{},p=a.pollen||{},i=x.infection||{};
 if(w.available){
  var f=num(w.daytimeMaxFeelsLike);
  if(f!=null&&f>=30)out.push(alert('heat',f>=35?'high':'watch','🌡️ Hőterhelés','A mai nappali hőérzet magas lehet. A kültéri terhelést tervezzétek óvatosabban.'));
  if(f!=null&&f<=-8)out.push(alert('cold','watch','🥶 Erős hideg','Réteges öltözet ajánlott.'));
  var uv=num(w.uvMax);if(uv!=null&&uv>=6)out.push(alert('uv','watch','☀️ Erős UV','A napvédelem különösen fontos a szabadtéri programoknál.'));
  var pd=num(w.pressureChange6h);if(pd!=null&&Math.abs(pd)>=6)
   out.push(alert('pressure','watch','🌀 Légnyomásváltozás','Jelentős nyomásváltozás. Egyeseknél fejfájással társulhat; ez önmagában nem bizonyít ok-okozati kapcsolatot.'));
  var gust=num(w.windGust);if(gust!=null&&gust>=60)out.push(alert('wind','watch','🌬️ Széllökések','Óvatosan az erős széllel a szabadtéri programoknál.'));
 }
 if(a.available){
  if(p.available&&num(p.level)>=2)out.push(alert('pollen','watch','🌿 Magas pollenterhelés','A legfrissebb pollenjelzés érzékenység esetén panaszokat okozhat.'));
  var aq=num(a.aqi);if(aq!=null&&aq>=60)out.push(alert('air',aq>=80?'high':'watch','🌫️ Levegőminőség','A mai levegőminőség mellett mérsékeljétek az intenzív kültéri terhelést, ha érzékenyek vagytok.'));
 }
 var epidemic=infectionNotice(i);if(epidemic)out.push(epidemic);
 out.sort(function(a,b){return (WARN[b.level]||0)-(WARN[a.level]||0)});
 return out;
}
function sourceInfo(x){
 var w=x.weather||{},a=x.air||{},i=x.infection||{},p=a.pollen||{};
 var s=[];
 s.push(w.available?'🌡️ '+fmt(w.temperature,0,'°C')+' · hőérzet '+fmt(w.apparentTemperature,0,'°C'):'🌡️ Nincs friss időjárási adat');
 s.push(w.available&&num(w.pressureChange6h)!=null?'🌀 6h légnyomás '+fmt(w.pressureChange6h,1,' hPa'):'🌀 Légnyomásváltozás: nincs adat');
 s.push(a.available&&num(a.aqi)!=null?'🌫️ Európai AQI '+fmt(a.aqi,0):'🌫️ Levegőminőség: nincs adat');
 s.push(p.available?'🌿 '+esc(p.name||'Pollen')+' · '+['alacsony','közepes','magas','nagyon magas'][Math.min(3,Math.max(0,num(p.level)||0))]:'🌿 Pollenadat: nincs adat');
 s.push(w.available&&num(w.uvMax)!=null?'☀️ UV index '+fmt(w.uvMax,1):'☀️ UV: nincs adat');
 s.push(i.available&&!i.stale?'🦠 NNGYK '+esc(i.sourceWeek||'heti jelentés'):'🦠 NNGYK: nincs friss heti adat');
 return s;
}
function archive(x,alerts){
 var a=read(ARCHIVE,[]);if(!Array.isArray(a))a=[];
 a=a.filter(function(r){return r.date!==x.date});
 // Only public observations + count, never private preference or medication name.
 a.push({date:x.date,source:x.source,warningCount:alerts.length,weatherAvailable:!!x.weather.available,airAvailable:!!x.air.available});
 a.sort(function(l,r){return r.date.localeCompare(l.date)});
 save(ARCHIVE,a.slice(0,14));
}
function styles(){
 if(el(STYLES))return;
 var n=document.createElement('style');n.id=STYLES;
 n.textContent=
 /* Three morning strips only: standalone icons, no colored tile backgrounds. */
  '#home .dailyStrip.sparkStrip,#home .dailyStrip.newsStrip,#home .dailyStrip.hhHealthStrip312{min-height:88px!important;grid-template-columns:74px minmax(0,1fr) 18px!important;gap:8px!important;padding:8px 11px!important}'+
  '#home .dailyStrip.sparkStrip .stripIcon,#home .dailyStrip.newsStrip .stripIcon,#home .dailyStrip.hhHealthStrip312 .stripIcon{width:72px!important;height:72px!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;overflow:visible!important;display:grid!important;place-items:center!important;font-size:55px!important;line-height:1!important}'+
  '#home .dailyStrip.sparkStrip .stripIcon .atlasIcon,#home .dailyStrip.newsStrip .stripIcon .atlasIcon{width:70px!important;height:70px!important;margin:0!important;filter:drop-shadow(0 3px 4px rgba(37,70,105,.13))!important}'+
  '#home .hhHealthStrip312 .stripIcon{filter:drop-shadow(0 2px 3px rgba(37,70,105,.09))}'+
  '#home .hhHealthStrip312{background:linear-gradient(135deg,#066e73,#1b9d8a);color:#fff}'+
 '#'+PAGE+'{min-height:100vh;background:linear-gradient(180deg,#eaf7f4,#f5fbfc);padding-bottom:95px;color:#153f56;box-sizing:border-box}'+
 '#'+PAGE+' .dh312Top{height:205px;box-sizing:border-box;position:relative;overflow:hidden;padding:16px;background-color:#eaf6fc;background-image:var(--hh-role-atlas);background-repeat:no-repeat;background-size:auto 200%;background-position:left top;color:#0b2d50}'+
 '#'+PAGE+' .dh312Back{position:absolute;z-index:3;top:14px;left:14px;width:38px;height:38px;border-radius:50%;border:1px solid rgba(23,63,97,.16);background:rgba(255,255,255,.78);color:#173f61;font-size:22px;cursor:pointer;backdrop-filter:blur(7px)}'+
 '#'+PAGE+' .dh312Top h1{position:absolute;z-index:2;left:56%;right:7px;top:50%;transform:translateY(-50%);font-size:clamp(18px,5vw,23px);line-height:1.12;margin:0;font-weight:900;letter-spacing:-.5px;color:#0b2d50;text-shadow:0 1px 0 rgba(255,255,255,.92)}'+
 '#'+PAGE+' .dh312Top h1 span{display:block;white-space:nowrap}'+
  '#'+PAGE+' .dh312Subline{font-size:11px;line-height:1.4;margin:0;padding:9px 13px 3px;color:#40677c;background:#eaf7f4}'+
 '#'+PAGE+' .dh312Body{padding:13px;max-width:780px;margin:0 auto;display:grid;gap:10px}'+
 '#'+PAGE+' .dh312Card{border:1px solid #dcebe9;background:white;padding:14px;border-radius:16px;box-shadow:0 4px 13px rgba(19,74,93,.055)}'+
 '#'+PAGE+' .dh312Card h2{font-size:15px;margin:0 0 8px}'+
 '#'+PAGE+' .dh312Card p{font-size:12px;line-height:1.55;margin:5px 0}'+
 '#'+PAGE+' .dh312Meta{font-size:10px;color:#5b7581;line-height:1.5}'+
 '#'+PAGE+' .dh312Warn{padding:8px;border-radius:11px;background:#fff7e9;margin:7px 0;border-left:4px solid #e8b247}'+
 '#'+PAGE+' .dh312Warn.high{background:#fff0f0;border-left-color:#e94e62}'+
 '#'+PAGE+' .dh312Warn b{display:block;font-size:12px}'+
 '#'+PAGE+' .dh312List{display:grid;gap:5px;font-size:12px}'+
 '#'+PAGE+' .dh312List>div{padding:5px 0;border-bottom:1px solid #edf2f2}'+
 '#'+PAGE+' .dh312Btn{padding:9px 11px;border:0;border-radius:10px;font-weight:800;font-size:12px;color:#fff;background:#19778d;cursor:pointer;margin:4px 5px 4px 0}'+
 '#'+PAGE+' .dh312Btn.secondary{background:#e7f3f4;color:#174c66}'+
 '#'+PAGE+' .dh312Form{display:grid;gap:9px;font-size:12px}'+
 '#'+PAGE+' .dh312Form label{display:flex;gap:8px;align-items:center}'+
 '#'+PAGE+' .dh312Form input[type=text]{width:100%;box-sizing:border-box;padding:10px;border:1px solid #bcd1d6;border-radius:9px;font-size:14px}'+
 '#'+PAGE+' .dh312Foot{font-size:10px;color:#607886;line-height:1.5}'+
 '@media(max-width:380px){#'+PAGE+' .dh312Top h1{font-size:17px;left:55%}}';
 document.head.appendChild(n);
}
function dh13DateLabel(date){
 var parts=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',year:'numeric',month:'numeric',day:'numeric',weekday:'long'}).formatToParts(date);
 var get=function(k){return (parts.find(function(a){return a.type===k})||{}).value||''};
 var months=['jan.','febr.','márc.','ápr.','máj.','jún.','júl.','aug.','szept.','okt.','nov.','dec.'],weekday=get('weekday');
 return get('year')+'. '+months[Number(get('month'))-1]+' '+Number(get('day'))+'. '+weekday.charAt(0).toLocaleUpperCase('hu-HU')+weekday.slice(1);
}
function ensurePage(){
 var page=el(PAGE);if(page)return page;
 var app=document.querySelector('.app')||document.body;
 page=document.createElement('section');page.id=PAGE;page.className='page';
 page.innerHTML='<div class="dh312Top"><button class="dh312Back" type="button" aria-label="HealthHub – vissza a főoldalra"><svg viewBox="0 0 40 30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 24C10 22 5 17 3 9c8 0 14 4 17 15Zm0 0C30 22 35 17 37 9c-8 0-14 4-17 15ZM20 24C11 15 15 6 20 2c5 4 9 13 0 22ZM11 26c5 2 13 2 18 0"/></svg><span>HealthHub</span></button><h1>Daily Health 360°<span id="dh5DateText" class="dh5HeaderDate">–</span></h1><button type="button" class="dh5ProfileChip" id="dh5ProfileSwitch" aria-label="Profilváltás"><span class="dh5ProfileMonogram" aria-hidden="true" id="dh5ProfileInitial">–</span><span><b id="dh5ProfileName">Profil</b><small>Profilváltás ⇄</small></span></button></div><div class="dh312Body"><div id="dh312Content" class="dh312Card"><p>Adatok betöltése…</p></div></div>';
 app.appendChild(page);
 page.querySelector('.dh312Back').addEventListener('click',function(){if(typeof window.show==='function')window.show('home')});
 page.querySelector('#dh5ProfileSwitch').addEventListener('click',dh12SwitchProfile);
 return page;
}
/* Use the established HealthHub profile controller; never change storage directly.
   The existing Daily Health profile event refreshes the report and archive. */
function dh12SwitchProfile(){
 var before=dh2Profile(),next=before==='monika'?'z':'m';
 var canonical=el('hhProfileStandard652');
 if(canonical&&typeof canonical.click==='function')canonical.click();
 else if(typeof window.hhToggleProfileOneClick==='function')window.hhToggleProfileOneClick();
 else if(typeof window.setProfile==='function')window.setProfile(next);
 else{window.alert('A profilváltó még nem érhető el.');return}
 // Older canonical controllers may change the state without dispatching the event.
 var after=dh2Profile(),page=el(PAGE);
 if(after&&after!==before&&page&&page.dataset.dh360Profile!==after){
  window.dispatchEvent(new CustomEvent('healthhub:profile-changed',{detail:{profile:after,code:after==='monika'?'m':'z'}}));
 }
}
function ensureStrip(){
 var news=document.querySelector('#home .dailyStrip.newsStrip'),home=el('home');if(!news||!home)return;
 var s=el(STRIP);
 if(!s){
  s=document.createElement('button');s.type='button';s.id=STRIP;s.className='dailyStrip hhHealthStrip312';
  s.innerHTML='<span class="stripIcon" aria-hidden="true">🩺</span><span><b>Daily Health</b><p id="dh312Teaser">Reggeli egészségügyi helyzetkép betöltése…</p></span><span class="arr" aria-hidden="true">›</span>';
  // Clicks are handled by delegation, including when Home is re-rendered.
 }
 if(news.nextElementSibling!==s)news.after(s);
}
function personalHtml(keys,x){
 if(window.HH_DAILY_HEALTH_SETTINGS_V317&&typeof window.HH_DAILY_HEALTH_SETTINGS_V317.renderPersonal==='function')return window.HH_DAILY_HEALTH_SETTINGS_V317.renderPersonal(keys,x,dh2Profile());
 var p=prefs(),out=[],active=dh2Profile();if(!active)return '<p>Válassz személyes profilt.</p>';
 if(active==='monika'&&keys.some(function(k){return k.key==='pollen'})){
  out.push('<p class="hhDailyAdvice582 hhDailyAdvice582--monika">🌿 <b>Mónika:</b> magas pollenterhelés látszik. Allergiás érzékenység esetén érdemes ellenőrizni az előírt napi rutinodat.'+
   (p.allergy?' <b>Indulás előtt ellenőrizd, hogy nálad van-e '+esc(p.allergyName||'az allergiagyógyszered')+'.</b>':'')+'</p>');
 }
 if(active==='zsolt'&&keys.some(function(k){return k.key==='pressure'})){
  out.push('<p class="hhDailyAdvice582 hhDailyAdvice582--zsolt">🌀 <b>Zsolt:</b> ha a légnyomásváltozással egy időben fejfájást tapasztalsz, érdemes rögzíteni a Tünetnaplóban.'+
   (p.headache?' Ellenőrizd a korábban megbeszélt, számodra biztonságos teendőket.':'')+'</p>');
 }
 if(keys.some(function(k){return k.key==='heat'})){
  out.push('<p>❤️ <b>Mindkettőtöknek:</b> hőségben a fizikai terhelést a saját egészségi állapototokhoz igazítsátok. Az előírt folyadék- vagy gyógyszerrendet ne változtassátok önállóan.</p>');
 }
 if(keys.some(function(k){return k.key==='air'}))out.push('<p>🌫️ <b>Mindkettőtöknek:</b> kedvezőtlen levegőn érdemes rövidebb, kevésbé intenzív kültéri mozgást tervezni.</p>');
 if(!out.length)out.push('<p>Ma nincs olyan ellenőrzött környezeti jelzés, amelyhez külön személyes emlékeztetőt társítottunk. Az adathiány nem jelent automatikusan alacsony kockázatot.</p>');
 return out.join('');
}

/* Daily Health Intelligence 2.0 phase 1: profile-bound, local-only observations.
   No new data upload, AI call, medical score, diagnosis, or persistent copy. */
function dh2Profile(){var p=localStorage.getItem('hh-profile');return p==='m'?'monika':p==='z'?'zsolt':null}
function dh2Day(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t))}
function dh2Shift(d,n){return new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)}
function dh2Fmt(n,d){return Number(n).toLocaleString('hu-HU',{maximumFractionDigits:d==null?0:d})}
function dh2Valid(n,lo,hi){return typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi}
function dh2Array(a){return Array.isArray(a)?a:[]}
function dh2Time(t,now){var v=Date.parse(t||'');return Number.isFinite(v)&&v<=now?v:null}
function dh2Summarize(p,c,food,env,now){
 var today=dh2Day(now),yesterday=dh2Shift(today,-1),rows=[],actions=[],coverage=0;
 function add(title,value,detail,has){rows.push({title:title,value:value,detail:detail,has:!!has});if(has)coverage++}
 if(!c||c.profile!==p||c.schema!=='healthhub.lena.context/1.1-local')c=null;
 if(!food||food.profileKey!==p||food.schemaVersion!=='healthhub.nutrition/1')food=null;
 var sl=dh2Array(c&&c.sleep&&c.sleep.recent).filter(function(a){var start=dh2Time(a&&a.startTime,now),end=dh2Time(a&&a.endTime,now);return start!==null&&end!==null&&end>start&&end-start<=16*3600000&&dh2Day(end)===today}).sort(function(a,b){return Date.parse(b.endTime)-Date.parse(a.endTime)});
 if(sl.length){var minutes=Math.round((Date.parse(sl[0].endTime)-Date.parse(sl[0].startTime))/60000);add('🌙 Éjszakai pihenés',Math.floor(minutes/60)+' óra '+minutes%60+' perc','Ma véget ért legutóbbi rögzített alvásszakasz; nem az igazolt teljes alvásidő.',true)}
 else add('🌙 Éjszakai pihenés','Nincs mai adat','Nem következtetünk az alvásminőségre.',false);
 var days=new Map();
 dh2Array(c&&c.activity&&c.activity.recent).forEach(function(a){if(a&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&a.date<=today&&!days.has(a.date))days.set(a.date,a)});
 function activity(d){var a=days.get(d),parts=[];if(a){if(dh2Valid(a.steps,1,150000))parts.push(dh2Fmt(a.steps)+' lépés');if(dh2Valid(a.activeMinutes,1,1440))parts.push(dh2Fmt(a.activeMinutes)+' aktív perc');if(dh2Valid(a.distanceKm,0.01,250))parts.push(dh2Fmt(a.distanceKm,1)+' km')}return parts.join(' · ')}
 var a0=activity(today),a1=activity(yesterday);
 add('🏃 Aktivitás',a1?'Tegnap: '+a1:'Tegnap: nincs igazolt adat',a0?'Ma eddig: '+a0+' · helyi aktivitási összesítő':'Mai aktivitási összesítő még nincs.',!!(a0||a1));
 var m=c&&c.metrics||{},vitals=[];
 function vital(label,obj,keys,lo,hi,unit,at){
  var t=obj&&dh2Time(obj[at||'measuredAt'],now);
  if(t==null||now-t>24*3600000)return;
  var vals=keys.map(function(k){return obj[k]});if(!vals.every(function(v,i){return dh2Valid(v,lo[i],hi[i])}))return;
  vitals.push(label+' '+vals.map(function(v){return dh2Fmt(v,1)}).join('/')+' '+unit+' ('+new Date(t).toLocaleTimeString('hu-HU',{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit'})+')');
 }
 vital('Vérnyomás',m.bloodPressure&&m.bloodPressure.latest,['systolic','diastolic'],[45,25],[300,200],'Hgmm');
 var before=vitals.length;
 vital('Pulzus',c&&c.heartRate&&c.heartRate.latest,['bpm'],[20],[260],'/perc','time');
 if(vitals.length===before)vital('Pulzus',m.pulse&&m.pulse.latest,['value'],[20],[260],'/perc');
 vital('SpO₂',m.oxygen&&m.oxygen.latest,['oxygenSaturation'],[30],[100],'%');
 add('❤️ Szenzorok és mérések',vitals.length?vitals.join(' · '):'Nincs igazolt 24 órás mérés','A legutóbbi elérhető mérések; nem klinikai minősítés.',!!vitals.length);
 var entries=new Map();
 dh2Array(food&&food.entries).forEach(function(e){if(!e||typeof e.id!=='string')return;var old=entries.get(e.id);if(!old||String(e.updatedAt||e.createdAt||'')>=String(old.updatedAt||old.createdAt||''))entries.set(e.id,e)});
 function intake(d){
  var list=Array.from(entries.values()).filter(function(e){return !e.deleted&&e.date===d}),tot={},known={},names=[];
  list.forEach(function(e){['kcal','protein','carbs','fat','fiber'].forEach(function(k){var n=e.nutrients&&e.nutrients[k];if(dh2Valid(n,0,k==='kcal'?20000:3000)){tot[k]=(tot[k]||0)+n;known[k]=(known[k]||0)+1}});
   if(dh2Valid(e.volumeMl,0,10000)){tot.ml=(tot.ml||0)+e.volumeMl;known.ml=(known.ml||0)+1}
   if(e.kind==='food'&&typeof e.name==='string'&&!names.includes(e.name))names.push(e.name.slice(0,70));
  });return {count:list.length,tot:tot,known:known,names:names.slice(0,5)};
 }
 function macros(x){return [['kcal','kcal'],['protein','g fehérje'],['carbs','g szénhidrát'],['fat','g zsír'],['fiber','g rost']].filter(function(k){return x.known[k[0]]}).map(function(k){return dh2Fmt(x.tot[k[0]],k[0]==='kcal'?0:1)+' '+k[1]}).join(' · ')}
 var f1=intake(yesterday),f0=intake(today),mac1=macros(f1),mac0=macros(f0);
 add('🍽️ Táplálkozás',mac1?'Tegnap naplózva: '+mac1:'Tegnap: nincs összesíthető tápérték',(f1.names.length?'Ételek: '+f1.names.join(', ')+'. ':'')+(mac0?'Ma eddig: '+mac0+'. ':'')+'Naplózott bevitel, nem feltétlenül teljes napi fogyasztás.',!!(mac1||mac0));
 add('💧 Folyadékbevitel',f1.known.ml?'Tegnap naplózva: '+dh2Fmt(f1.tot.ml)+' ml':'Tegnap: nincs naplózott mennyiség',f0.known.ml?'Ma eddig: '+dh2Fmt(f0.tot.ml)+' ml. Nem hidratáltsági diagnózis.':'A mai mennyiség nem ismert. Egyéni orvosi folyadékcél esetén az az irányadó.',!!(f0.known.ml||f1.known.ml));
 var w=m.weight&&m.weight.latest,wt=w&&dh2Time(w.measuredAt,now),wtOk=wt!=null&&now-wt<=30*86400000&&dh2Valid(w.weightKg,20,400);
 var trends=[];
 [7,30].forEach(function(n){var start=dh2Shift(today,-n),valid=Array.from(days.values()).filter(function(a){return a.date>=start&&a.date<today&&dh2Valid(a.steps,1,150000)});if(valid.length>=3)trends.push(n+' nap: átlag '+dh2Fmt(valid.reduce(function(t,a){return t+a.steps},0)/valid.length)+' lépés ('+valid.length+'/'+n+' nap)')});
 add('📈 Saját trendek',trends.length?trends.join(' · '):'Még nincs elég igazolt napi lépésszám',wtOk?'Legutóbbi testsúly: '+dh2Fmt(w.weightKg,1)+' kg · '+dh2Day(wt)+'.':'Friss testsúlymérés nem elérhető.',!!(trends.length||wtOk));
 var weather=env&&env.date===today&&env.weather&&env.weather.available?env.weather:null,air=env&&env.date===today&&env.air&&env.air.available?env.air:null,inf=env&&env.date===today&&env.infection&&env.infection.available?env.infection:null;
 var envParts=[];
 if(weather&&dh2Valid(weather.apparentTemperature,-80,80))envParts.push('hőérzet '+dh2Fmt(weather.apparentTemperature,1)+' °C');
 if(weather&&dh2Valid(weather.pressureChange6h,-60,60))envParts.push('légnyomásváltozás 6 óra alatt '+dh2Fmt(weather.pressureChange6h,1)+' hPa');
 if(air&&dh2Valid(air.aqi,0,1000))envParts.push('AQI '+dh2Fmt(air.aqi));
 if(air&&air.pollen&&air.pollen.available&&dh2Valid(air.pollen.level,0,3))envParts.push('pollenjelzés '+dh2Fmt(air.pollen.level)+'/3');
 add('🌦️ Környezet és járványfigyelő',envParts.length?envParts.join(' · '):'Nincs friss környezeti összesítő',inf?(inf.stale?'A járványügyi jelentés elavult: nem mai kockázatbecslés.':'Legutóbbi heti járványjelentés: '+String(inf.sourceWeek||inf.periodEnd||'dátum ismeretlen').slice(0,60)+'.'):'Járványügyi adat nem érhető el.',!!(envParts.length||inf&&!inf.stale));
 if(!sl.length)actions.push('Ellenőrizd az éjszakai alvásadat beérkezését az Alvás modulban.');
 if(!mac1&&!f1.known.ml)actions.push('A tegnapi étel- és italnapló hiányos lehet; érdemes ellenőrizni.');
 if(!vitals.length)actions.push('A személyes mérési rutinod szerint ellenőrizd az eszközök adatait.');
 if(inf&&inf.stale)actions.push('A járványügyi helyzethez ne az elavult heti adatból indulj ki.');
 if(!actions.length)actions.push('A saját, korábban meghatározott egészségügyi céljaid és mérési rutinod szerint tervezd a napot.');
 return {profile:p,rows:rows,coverage:coverage,actions:actions.slice(0,3),date:today};
}


/* Daily Health 360: profile-specific evidence, read-only adapters. */
var dh4Sources={},dh4Loading={},dh4Epoch=0;
function dh4Expand(r,c,f,env,s,now,sym){
 var p=r.profile,today=r.date,y=dh2Shift(today,-1);
 if(!c||c.profile!==p||c.schema!=='healthhub.lena.context/1.1-local')c=null;
 if(!f||f.profileKey!==p||f.schemaVersion!=='healthhub.nutrition/1')f=null;
 s=s||{};
 var raw=s.hc&&s.hc.profile===p&&s.hc.raw&&(!s.hc.raw.profile||s.hc.raw.profile===p)?s.hc.raw:null;
 var rec=raw&&raw.records||{},sam=s.sam&&s.sam.profile===p?s.sam:null;
 var dw=s.digital&&s.digital.profileKey===p&&s.digital.schema==='healthhub.digital-wellbeing/1'&&s.digital.missingIsUnknown===true?s.digital:null;
 function add(title,value,detail,ai){r.rows.push({title:title,value:value||'Nincs ellenőrzött adat',detail:detail,has:!!value,ai:ai===false?false:undefined});if(value)r.coverage++}
 function fmt(n,unit){return dh2Fmt(n,1)+' '+unit}
 function stamp(x){return dh2Time(x&&x.time,now)}
 function latest(key,field,lo,hi,days){return dh2Array(rec[key]).filter(function(x){var t=stamp(x);return t!==null&&now-t<=days*86400000&&dh2Valid(x[field],lo,hi)}).sort(function(a,b){return stamp(b)-stamp(a)})[0]}
 function listDay(a,d){return dh2Array(a).filter(function(x){return x&&x.date===d})}
 function dayEnd(a,d){return dh2Array(a).filter(function(x){var t=dh2Time(x&&x.endTime,now);return t!==null&&dh2Day(t)===d})}
 var night=dayEnd(sam&&sam.sleepSessions,today).filter(function(x){return dh2Valid(x.sleepMinutes,1,1440)}).sort(function(a,b){return b.sleepMinutes-a.sleepMinutes})[0],energy=listDay(sam&&sam.energyScores,today)[0],sp=[];
 if(night){sp.push(night.sleepMinutes+'p Samsung alvás');if(dh2Valid(night.sleepScore,0,100))sp.push('alváspont '+night.sleepScore+'/100')}
 var hcn=dayEnd(rec.sleepSessions,today).filter(function(x){var a=dh2Time(x.startTime,now),b=dh2Time(x.endTime,now);return a!==null&&b>a&&b-a<=16*3600000}).sort(function(a,b){return Date.parse(b.endTime)-Date.parse(a.endTime)})[0];
 if(hcn){
  var start=Date.parse(hcn.startTime),end=Date.parse(hcn.endTime);
  [[5,'mély'],[6,'REM'],[4,'könnyű'],[1,'ébren']].forEach(function(k){
   var spans=dh2Array(hcn.stages).filter(function(x){return Number(x.stage)===k[0]}).map(function(x){return [Math.max(start,Date.parse(x.startTime)),Math.min(end,Date.parse(x.endTime))]}).filter(function(x){return x[1]>x[0]}).sort(function(a,b){return a[0]-b[0]}),last=start,total=0;
   spans.forEach(function(a){var b=Math.max(last,a[0]);if(a[1]>b){total+=a[1]-b;last=a[1]}});if(total)sp.push(k[1]+' '+Math.round(total/60000)+'p');
  });
 }
 add('🌙 Részletes alvás',sp.join(' · '),'Samsung alvásidő/pontszám és a leghosszabb mai HC szakasz fázisai külön forrásból; nem összeadandók.');
 add('🔋 Energy Score',energy&&dh2Valid(energy.energyScore,0,100)?Math.round(energy.energyScore)+'/100':'','Samsung saját pontszáma, nem klinikai regenerációmérés.');
 var ns=[];
 [['nightOxygen','minPercent','maxPercent','percent','SpO₂','%',50,100],['nightSkinTemperature','minCelsius','maxCelsius','celsius','bőrhő','°C',10,45]].forEach(function(k){
  var a=dayEnd(sam&&sam[k[0]],today).filter(function(x){return !night||x.sleepUid===night.uid})[0];if(!a)return;
  var vs=[a[k[1]],a[k[2]]].filter(function(v){return dh2Valid(v,k[6],k[7])});if(!vs.length&&dh2Valid(a[k[3]],k[6],k[7]))vs=[a[k[3]]];if(vs.length)ns.push(k[4]+' '+vs.map(function(v){return dh2Fmt(v,1)}).join('–')+' '+k[5]);
 });
 add('🌡️ Éjszakai szenzorok',ns.join(' · '),'A legutóbbi mai éjszakai adatablak, nem teljes éjszakai átlag; a bőrhő nem testmaghő.');
 var more=[];
 [['restingHeartRate','bpm',20,260,1,'nyugalmi pulzus','/p'],['bloodGlucose','mmolL',1,60,1,'vércukor','mmol/l'],['vo2Max','mlKgMin',1,110,30,'VO₂ max','ml/kg/p'],['bodyFat','percent',2,75,30,'testzsír','%'],['weight','kg',20,400,30,'súly','kg']].forEach(function(k){var a=latest(k[0],k[1],k[2],k[3],k[4]);if(a)more.push(k[5]+' '+fmt(a[k[1]],k[6])+' ('+dh2Day(stamp(a))+')')});
 add('❤️ További mérések és testösszetétel',more.join(' · '),'Health Connect, mért időpont szerint. HRV/légzés nem igazolt ebben az exportban.');
 var daily=listDay(rec.dailyActivity,y)[0],sd=sam&&sam.days&&typeof sam.days.get==='function'?sam.days.get(y):null,act=[];
 if(daily)[['activeCaloriesKcal','aktív kcal',1,25000],['totalCaloriesKcal','teljes kcal',1,30000],['elevationGainMeters','m emelkedés',0,12000],['floorsClimbed','emelet',0,1000]].forEach(function(k){if(dh2Valid(daily[k[0]],k[2],k[3]))act.push(dh2Fmt(daily[k[0]])+' '+k[1])});
 if(sd&&dh2Valid(sd.activeCaloriesKcal,1,25000)&&!(daily&&dh2Valid(daily.activeCaloriesKcal,1,25000)))act.push(dh2Fmt(sd.activeCaloriesKcal)+' Samsung aktív kcal');
 add('🔥 Energiafelhasználás és terep',act.join(' · '),'Tegnapi forrásösszesítők, az aktív és teljes kalória nem összeadandó.');
 var workouts=dayEnd(rec.exerciseSessions,y).filter(function(x){var a=dh2Time(x.startTime,now),b=dh2Time(x.endTime,now);return a!==null&&b>a&&b-a<=86400000}),wsrc='Health Connect';
 if(!workouts.length){workouts=dayEnd(sam&&sam.exerciseSessions,y).filter(function(x){return dh2Time(x.startTime,now)!==null&&Date.parse(x.endTime)>Date.parse(x.startTime)});wsrc='Samsung SDK'}
 var seen=new Set(),ws=workouts.filter(function(x){var k=x.startTime+'|'+x.endTime;if(seen.has(k))return false;seen.add(k);return true});
 add('🏋️ Edzésnapló',ws.length?ws.length+' tegnapi edzés · '+ws.slice(0,5).map(function(x){return Math.round((Date.parse(x.endTime)-Date.parse(x.startTime))/60000)+'p'}).join(', '):'',wsrc+'; átfedő időablakokat nem összegezzük.');
 var peak=listDay(sam&&sam.hourlySteps,y).filter(function(x){return dh2Valid(x.steps,1,100000)}).sort(function(a,b){return b.steps-a.steps})[0];
 add('🕒 Óránkénti aktivitás',peak?peak.hour+' órakor '+dh2Fmt(peak.steps)+' lépés':'','Tegnapi legaktívabb megfigyelt órasáv, Samsung SDK.');
 var emap=new Map();dh2Array(f&&f.entries).forEach(function(e){if(!e||typeof e.id!=='string')return;var old=emap.get(e.id);if(!old||String(e.updatedAt||e.createdAt||'')>=String(old.updatedAt||old.createdAt||''))emap.set(e.id,e)});
 var entries=Array.from(emap.values()).filter(function(e){return !e.deleted&&e.date===y}),micro=[];
 [['vitc','C-vit. mg'],['b6','B6 mg'],['calcium','Ca mg'],['magnesium','Mg mg'],['potassium','K mg'],['omega3','Omega-3 mg']].forEach(function(k){var vals=entries.map(function(e){return e.nutrients&&e.nutrients[k[0]]}).filter(function(n){return dh2Valid(n,0,100000)});if(vals.length)micro.push(dh2Fmt(vals.reduce(function(a,b){return a+b},0),1)+' '+k[1])});
 add('🥑 Mikrotápanyagok',micro.join(' · '),'Tegnapi részleges naplóértékek; hiányállapot ebből nem állapítható meg.');
 var drinks=entries.filter(function(e){return dh2Valid(e.volumeMl,1,10000)}),drinkNames=drinks.map(function(e){return typeof e.name==='string'?e.name.slice(0,60):''}).filter(Boolean);
 add('☕ Étel- és italmintázat',entries.length?entries.length+' tegnapi bejegyzés · '+drinks.length+' ital':'',drinkNames.length?'Naplózott italok: '+Array.from(new Set(drinkNames)).slice(0,8).join(', ')+'. Koffein/cukor csak hiteles tápérték esetén.':'Nincs igazolt italtípus.');
 var hcFood=listDay(rec.dailyNutrition,y)[0];
 add('🥗 Health Connect táplálkozás',hcFood&&dh2Valid(hcFood.energyKcal,1,30000)?fmt(hcFood.energyKcal,'kcal'):'','Külön aggregátum; a saját ételnaplóval nem adjuk össze.');
 var bmap=new Map();dh2Array(f&&f.body).forEach(function(e){if(!e||!e.id)return;var a=bmap.get(e.id);if(!a||String(e.updatedAt||'')>=String(a.updatedAt||''))bmap.set(e.id,e)});
 var br=Array.from(bmap.values()).filter(function(e){return !e.deleted&&[today,y].includes(e.date)}),st=br.filter(function(e){return e.kind==='stool'}),ur=br.filter(function(e){return e.kind==='urine'});
 add('🚻 Testi megfigyelések',br.length?st.length+' széklet-, '+ur.length+' vizeletbejegyzés':'','Helyi napló; a Bristol- és színértékek nem diagnózisok. Érzékeny részletek nem kerülnek az AI-ba.',false);
 var evening=0,covered=0,total=0,dparts=[],digitalHours=new Map();
 if(dw&&Number.isFinite(dw.collectedAtMs)&&dw.collectedAtMs<=now+300000&&now-dw.collectedAtMs<=48*3600000){
  dh2Array(dw.hours).filter(function(h){return h&&Number.isSafeInteger(h.hourStartMs)&&h.hourStartMs+3600000<=now&&dh2Day(h.hourStartMs)===y&&dh2Valid(h.observedForegroundMs,1,3600000)}).forEach(function(h){if(digitalHours.has(h.hourStartMs))return;digitalHours.set(h.hourStartMs,h.observedForegroundMs);total+=h.observedForegroundMs;covered++;var hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',hour:'2-digit',hourCycle:'h23'}).format(new Date(h.hourStartMs)));if(hour>=20)evening+=h.observedForegroundMs});
  if(covered){dparts.push(Math.round(total/60000)+'p előtéridő ('+covered+' órasáv)');if(evening)dparts.push(Math.round(evening/60000)+'p este 20–24h')}
 }
 add('📱 Digital Health',dparts.join(' · '),'Tegnapi megfigyelt alkalmazás-előtéridő, nem teljes képernyőidő; hiányzó órák ismeretlenek.');
 var symptoms=dh2Array(sym&&sym.events).filter(function(e){var t=dh2Time(e&&e.eventAt,now);return e&&e.profile===p&&!e.deletedAt&&t!==null&&now-t<=7*86400000});
 add('📝 Tünetnapló',symptoms.length?symptoms.length+' bejegyzés az utóbbi 7 napban':'','Helyi, profilszűrt napló. Panaszok szövege nem kerül az AI-ba.',false);
 var meds=dh2Array(c&&c.medications),supp=dh2Array(c&&c.supplements);
 add('💊 Gyógyszerek és kiegészítők',meds.length||supp.length?meds.length+' gyógyszer · '+supp.length+' kiegészítő a helyi listán':'','Csak a helyi lista elérhetősége, nem igazolt aktuális gyógyszerrend; nincs AI-továbbítás.',false);
 var docs=c&&c.documents,appointments=dh2Array(c&&c.appointments);
 add('🏥 Kórtörténet és leletek',docs&&dh2Valid(docs.count,1,100000)?docs.count+' helyi dokumentumindex':'','Csak indexlefedettség. Leletek tartalmi elemzése külön hozzájárulást igényel.',false);
 add('📅 Orvosi naptár',appointments.length?appointments.length+' helyi időpontbejegyzés':'','Nem igazolt közelgő időpontok; tartalom nem kerül az AI-ba.',false);
 var ww=env&&env.date===today&&env.weather&&env.weather.available?env.weather:null,aa=env&&env.date===today&&env.air&&env.air.available?env.air:null,extra=[];
 if(ww)[['temperature','°C'],['pressureHpa','hPa'],['windGust','km/h széllökés'],['uvMax','UV']].forEach(function(k){if(dh2Valid(ww[k[0]],-80,1500))extra.push(fmt(ww[k[0]],k[1]))});
 if(aa&&dh2Valid(aa.pm25,0,1000))extra.push(fmt(aa.pm25,'µg/m³ PM2.5'));
 if(aa&&aa.pollen&&aa.pollen.available&&typeof aa.pollen.name==='string')extra.push(aa.pollen.name.slice(0,30)+' pollen');
 add('🌿 Részletes környezet',extra.join(' · '),'Napi környezeti forrás; nem személyes kockázatbecslés.');
 var wt=c&&c.metrics&&c.metrics.weight,wtparts=[];
 if(wt)[['delta7d','7 nap','qualityWarning7d'],['delta30d','30 nap','qualityWarning30d']].forEach(function(k){if(!wt[k[2]]&&dh2Valid(wt[k[0]],-30,30))wtparts.push(k[1]+' '+fmt(wt[k[0]],'kg'))});
 add('📊 Testsúlytrend',wtparts.join(' · '),'Csak a meglévő minőségellenőrzött trendek.');
 /* UI chart series only, excluded from the AI prompt. Actual observations, no synthetic trend. */
 var weights=new Map(),pulseBins=new Map();
 dh2Array(rec.weight).forEach(function(x){var t=dh2Time(x&&x.time,now);if(t===null||now-t>30*86400000||!dh2Valid(x.kg,20,400))return;var day=dh2Day(t),old=weights.get(day);if(!old||t>old.t)weights.set(day,{t:t,v:x.kg})});
 dh2Array(rec.heartRate).forEach(function(g){dh2Array(g&&g.samples).forEach(function(x){var t=dh2Time(x.time||g.startTime||g.endTime,now);if(t===null||now-t>24*3600000||!dh2Valid(x.bpm,20,260))return;var h=Math.floor(t/3600000),v=pulseBins.get(h)||{sum:0,n:0};v.sum+=x.bpm;v.n++;pulseBins.set(h,v)})});
 var waterDays=new Map();
 Array.from(emap.values()).forEach(function(e){if(!e||e.deleted||typeof e.date!=='string'||e.date<dh2Shift(today,-7)||e.date>=today||!dh2Valid(e.volumeMl,1,10000))return;waterDays.set(e.date,(waterDays.get(e.date)||0)+e.volumeMl)});
 r.visual={weight:Array.from(weights.values()).sort(function(a,b){return a.t-b.t}).slice(-7).map(function(a){return a.v}),pulse:Array.from(pulseBins.entries()).sort(function(a,b){return a[0]-b[0]}).slice(-12).map(function(a){return a[1].sum/a[1].n}),water:Array.from(waterDays.entries()).sort(function(a,b){return a[0].localeCompare(b[0])}).map(function(a){return a[1]}),digital:Array.from(digitalHours.entries()).sort(function(a,b){return a[0]-b[0]}).map(function(a){return a[1]/60000})};
 r.digitalObserved=covered>0;r.eveningObserved=evening>0;r.energyObserved=!!(energy&&dh2Valid(energy.energyScore,0,100));return r;
}
function dh4Context(p,c,s,now){
 var valid=c&&c.profile===p&&c.schema==='healthhub.lena.context/1.1-local';
 var h=s&&s.hc,raw=h&&h.profile===p&&h.raw&&(!h.raw.profile||h.raw.profile===p)?h.raw:null,rec=raw&&raw.records;
 if(!rec)return valid?c:null;
 var out=Object.assign({},valid?c:{profile:p,schema:'healthhub.lena.context/1.1-local'});
 var days=new Map(),today=dh2Day(now);
 dh2Array(rec.dailyActivity).forEach(function(a){if(!a||!/^\d{4}-\d{2}-\d{2}$/.test(a.date)||a.date>today)return;var d={date:a.date};if(dh2Valid(a.steps,1,150000))d.steps=a.steps;if(dh2Valid(a.distanceMeters,1,250000))d.distanceKm=a.distanceMeters/1000;if(dh2Valid(a.activeMinutes,1,1440))d.activeMinutes=a.activeMinutes;days.set(a.date,d)});
 dh2Array(out.activity&&out.activity.recent).forEach(function(a){if(!a||!a.date)return;var d=days.get(a.date)||{date:a.date};['steps','distanceKm','activeMinutes'].forEach(function(k){if(dh2Valid(a[k],0.0001,150000))d[k]=a[k]});days.set(a.date,d)});
 out.activity=Object.assign({},out.activity,{recent:Array.from(days.values())});
 var sleeps=dh2Array(out.sleep&&out.sleep.recent),more=dh2Array(rec.sleepSessions).filter(function(a){var start=dh2Time(a&&a.startTime,now),end=dh2Time(a&&a.endTime,now);return start!==null&&end!==null&&end>start&&end-start<=16*3600000});
 if(more.length)out.sleep=Object.assign({},out.sleep,{recent:sleeps.concat(more)});
 var met=Object.assign({},out.metrics),w=met.weight&&met.weight.latest,wt=w&&dh2Time(w.measuredAt,now);
 var recent=dh2Array(rec.weight).filter(function(a){var t=dh2Time(a&&a.time,now);return t!==null&&now-t<=30*86400000&&dh2Valid(a.kg,20,400)}).sort(function(a,b){return Date.parse(b.time)-Date.parse(a.time)})[0];
 if(recent&&(wt==null||Date.parse(recent.time)>wt))met.weight=Object.assign({},met.weight,{latest:{weightKg:recent.kg,measuredAt:recent.time,source:'Health Connect'}});
 out.metrics=met;return out;
}
function dh18Nutrition(p,local,remote){
 function valid(x){return x&&x.schemaVersion==='healthhub.nutrition/1'&&x.profileKey===p&&Array.isArray(x.entries)}
 var a=valid(local)?local:null,b=valid(remote)?remote:null;
 if(!a&&!b)return null;if(!a||!b)return a||b;
 function combine(k){
  var m=new Map();[b,a].forEach(function(doc){dh2Array(doc[k]).forEach(function(e){if(!e||typeof e.id!=='string')return;var old=m.get(e.id),t=String(e.updatedAt||e.createdAt||''),ot=old&&String(old.updatedAt||old.createdAt||'');if(!old||t>ot||t===ot&&(e.deleted||!old.deleted))m.set(e.id,e)})});return Array.from(m.values());
 }
 return Object.assign({},b,a,{entries:combine('entries'),body:combine('body')});
}
function dh18Food(p){var s=dh4Sources[p];return dh18Nutrition(p,read('hh-nutrition-PREVIEW-v592-'+p,null),s&&s.nutrition)}
function dh4Report(p,c,f,env,now){var s=dh4Sources[p];f=dh18Nutrition(p,f,s&&s.nutrition);c=dh4Context(p,c,s,now);var r=dh4Expand(dh2Summarize(p,c,f,env,now),c,f,env,s,now,read('hh-symptom-journal-v1',null));r.trend=dh3Trend(p,c,now);return r}
async function dh4Read(p){
 if(dh4Loading[p])return dh4Loading[p];var generation=dh4Epoch;
 var api=window.HH_DAILY_HEALTH_SYNC_V319,auth=api&&api.getStatus&&api.getStatus(),cloud=auth&&auth.authenticated&&Array.isArray(auth.authorizedProfiles)&&auth.authorizedProfiles.includes(p);
 var safe=function(fn){return Promise.race([Promise.resolve().then(fn).catch(function(){return null}),new Promise(function(ok){setTimeout(function(){ok(null)},10000)})])};
 dh4Loading[p]=(async function(){
  var values=await Promise.all([
   safe(function(){return window.hhReadDailyHealthImport360&&window.hhReadDailyHealthImport360(p)}),
   safe(function(){return cloud&&window.HH_SAMSUNG_SOURCE_V371&&window.HH_SAMSUNG_SOURCE_V371.load(p,window.HH_DROPBOX_VAULT)}),
   safe(function(){return cloud&&window.HH_DW_VAULT_V507&&window.HH_DW_VAULT_V507.read(p)}),
   safe(async function(){if(!cloud||!window.HH_HEALTH_CONNECT_SOURCE_V1015)return null;var got=await window.HH_HEALTH_CONNECT_SOURCE_V1015.read(p);var raw=got&&got.raw;return raw&&raw.profile===p&&raw.records?{profile:p,raw:raw}:null}),
   safe(async function(){var api=window.HH_NUTRITION_CLOUD_V626;if(!cloud||!api||!api.connected())return null;var got=await api.download(p);var doc=got&&got.data;return doc&&doc.profileKey===p&&doc.schemaVersion==='healthhub.nutrition/1'?doc:null})
  ]);
  if(generation!==dh4Epoch)return;
  var a=values[1],local=values[0],remote=values[3];var hc=remote&&(!local||Date.parse(remote.raw.exportedAt)>=Date.parse(local.raw.exportedAt)||!Number.isFinite(Date.parse(local.raw.exportedAt)))?remote:local;dh4Sources[p]={hc:hc,sam:a&&a.status==='ready'?a.data:null,digital:values[2],nutrition:values[4],at:Date.now()};
 })().finally(function(){if(generation===dh4Epoch)delete dh4Loading[p]});
 return dh4Loading[p];
}

/* Rebel Léna Doctor: local narrative + explicitly consented AI interpretation. */
var dh3Notes={},dh3Busy={},dh3Errors={},dh3Epoch=0,dh16States={},dh16Loading={};
function dh3Key(p,d){return p+'|'+d}
function dh3Trend(p,c,now){
 if(!c||c.profile!==p||c.schema!=='healthhub.lena.context/1.1-local')return '';
 var today=dh2Day(now),prev=dh2Shift(today,-1),start=dh2Shift(prev,-7),map=new Map();
 dh2Array(c.activity&&c.activity.recent).forEach(function(a){if(a&&a.date>=start&&a.date<=prev&&dh2Valid(a.steps,1,150000)&&!map.has(a.date))map.set(a.date,a.steps)});
 var y=map.get(prev);map.delete(prev);var base=Array.from(map.values());
 if(y===undefined||base.length<5)return '';
 var avg=base.reduce(function(t,n){return t+n},0)/base.length,delta=Math.round((y/avg-1)*100);
 if(Math.abs(delta)<10)return 'A tegnapi lépésszámod nagyjából az előző heti saját átlagod körül alakult ('+base.length+'/7 nap elérhető).';
 return 'Tegnap a lépésszámod '+Math.abs(delta)+'%-kal '+(delta>0?'magasabb':'alacsonyabb')+' volt az előző hét elérhető átlagánál ('+base.length+'/7 nap). Az okát ebből nem tudjuk megállapítani.';
}
function dh3Narrative(r){
 var a=r.rows,parts=[];
 if(a[7]&&a[7].has)parts.push('Az alvásodról részletes mérés is érkezett; a források eltérő mutatóit külön kezelem.');
 else if(a[0].has)parts.push('Az éjszakai pihenésedről van rögzített szakasz, de ez nem feltétlenül a teljes alvásod.');
 else parts.push('Az éjszakai alvásadat még hiányzik. Az óra néha kevésbé beszédes, mint szeretnénk, a regenerációdról viszont nem találgatok.');
 if(r.trend)parts.push(r.trend);
 else if(a[1].has)parts.push('A mozgásodat a saját korábbi napjaidhoz érdemes mérni; a biztos összehasonlításhoz még adat kell.');
 if(a[3].has||a[4].has)parts.push('Az étel- és italnapló segít megérteni a napod ritmusát, de nem biztos, hogy minden elfogyasztott étel és ital szerepel benne.');
 if(a[2].has)parts.push('A méréseid is megérkeztek. Ezeket a mérési körülményeiddel és saját előzményeiddel együtt érdemes értelmezni.');
 if(a[6].has)parts.push('A külső körülményeket is figyelem, de a környezeti jelzés önmagában nem magyarázza a tüneteidet.');
 if(r.digitalObserved)parts.push(r.eveningObserved?'Az esti telefonhasználatot is látom: az alvásoddal együtt érdemes figyelni, de egyetlen este még nem bizonyít semmit.':'A tegnapi digitális aktivitásról is van megfigyelés, a hiányzó órákból nem következtetek.');
 if(r.energyObserved)parts.push('A Samsung energiapontszámod is megérkezett; kiegészítő jelzés, nem orvosi minősítés.');
 if(a[6].detail.includes('elavult'))parts.push('A járványügyi forrás régi, abból ma nem jósolunk.');
 return parts.slice(0,4).join(' ');
}

/* Daily Intelligence v16: only approved aggregates, server-side daily dedupe. */
function dh16Auth(p){
 var api=window.HH_DAILY_HEALTH_SYNC_V319,st=api&&api.getStatus&&api.getStatus();
 return st&&st.authenticated&&Array.isArray(st.authorizedProfiles)&&st.authorizedProfiles.includes(p)?api:null;
}
function dh16Snapshot(p,state){
 var c=null;try{c=window.hhGetLenaHealthContext289&&window.hhGetLenaHealthContext289(p)}catch(_){}
 var env=context(),food=dh18Food(p),r=dh4Report(p,c,food,env,Date.now());
 var allowed=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,18,23,24];
 var rows=r.rows.map(function(a,id){
  if(!a.has||a.ai===false||!allowed.includes(id))return null;
  var detail=String(a.detail||'');
  // Do not transmit free-text food names or other user-entered note text.
  if(id===3)detail=detail.replace(/^Ételek: .*?\.\s*(?=Ma eddig:|Naplózott bevitel)/,'');
  if(id===15)detail='Naplózott bejegyzések száma; nem igazolt teljes fogyasztás.';
  if(id===3&&detail.startsWith('Ételek:'))detail='Naplózott bevitel, nem feltétlen teljes.';
  if(id===23)detail='Mai környezeti forrás; nem személyes kockázatbecslés.';
  return {id:id,value:String(a.value).slice(0,400),detail:detail.slice(0,300)};
 }).filter(Boolean);
 var inf=env.infection||{},epidemic=inf.available&&!inf.stale?(inf.signals||[]).filter(function(a){return a&&a.name&&a.label&&!a.stale}).slice(0,7).map(function(a){return {name:a.name,label:a.label}}):[];
 var snapshot={date:r.date,rows:rows,trend:r.trend||'',epidemic:epidemic,epidemicWeek:inf.available&&!inf.stale?inf.sourceWeek||'':''};
 if(state&&state.foodNames===true&&food){
  var y=dh2Shift(r.date,-1);
  snapshot.foodDetails=dh2Array(food.entries).filter(function(e){return e&&!e.deleted&&[r.date,y].includes(e.date)&&typeof e.name==='string'&&['food','drink'].includes(e.kind)}).sort(function(a,b){return (b.date+' '+(b.time||'')).localeCompare(a.date+' '+(a.time||''))}).slice(0,24).map(function(e){var q=typeof e.quantityText==='string'?e.quantityText:dh2Valid(e.volumeMl,1,10000)?e.volumeMl+' ml':typeof e.quantity==='number'&&typeof e.unit==='string'?e.quantity+' '+e.unit:'';return {period:e.date===r.date?'today':'yesterday',kind:e.kind,name:e.name.slice(0,80),quantity:q.slice(0,48),time:typeof e.time==='string'?e.time.slice(0,5):''}});
 }
 return snapshot;
}
function dh16Apply(p,key,result,epoch){
 if(epoch!==dh3Epoch||key!==dh3Key(p,day()))return;
 if(!result||result.ok!==true||result.day!==day())throw Error('Érvénytelen riportállapot.');
 dh16States[key]=result;
 if(result.enabled&&result.report&&typeof result.report.answer==='string')dh3Notes[key]=result.report.answer;
 else delete dh3Notes[key];
 if(result.error)dh3Errors[key]=String(result.error).slice(0,200);else delete dh3Errors[key];
}
async function dh16Run(action,p){
 p=p||dh2Profile();if(!p||p!==dh2Profile())return;
 var api=dh16Auth(p),key=dh3Key(p,day()),epoch=dh3Epoch;
 if(!api){dh3Errors[key]='A privát AI-riporthoz jelentkezz be a Központi Health Vaultba.';render();return}
 if(dh16Loading[key])return dh16Loading[key];
 dh3Busy[key]=true;
 dh16Loading[key]=(async function(){
  var request=function(a,snap){return api.request('/functions/v1/healthhub-daily-intelligence',{method:'POST',data:{action:a,profile:p,consentVersion:1,foodConsentVersion:1,snapshot:snap}})};
  try{
   var result=await request(['enable','disable','food_opt_in','food_opt_out'].includes(action)?action:'status');
   dh16Apply(p,key,result,epoch);
   if(epoch!==dh3Epoch||p!==dh2Profile()||key!==dh3Key(p,day()))return;
   if(['disable','food_opt_in','food_opt_out'].includes(action)||!result.enabled||result.keyReady===false)return;
   if(action==='retry'||!result.report){
    var snap=dh16Snapshot(p,result);
    if(!snap.rows.some(function(x){return ![6,23].includes(x.id)})){dh3Errors[key]='Még nincs elég ellenőrzött saját adat az AI-riporthoz.';return}
    if(!dh16Auth(p))return;
    result=await request(action==='retry'?'retry':'generate',snap);
    dh16Apply(p,key,result,epoch);
   }
  }catch(e){if(epoch===dh3Epoch)dh3Errors[key]='A privát AI-riport most nem érhető el. A helyi adatok továbbra is láthatók.'}
  finally{if(epoch===dh3Epoch){delete dh3Busy[key];delete dh16Loading[key];if(dh2Profile()===p&&key===dh3Key(p,day()))render()}}
 })();
 render();return dh16Loading[key];
}
function dh3Generate(){
 var p=dh2Profile();if(!p)return;
 var name=p==='monika'?'Mónika':'Zsolt';
 if(!window.confirm(name+' profilján engedélyezed a napi automatikus AI-riportot? Az ellenőrzött összesített szenzor-, alvás-, aktivitási, táplálkozási, folyadék-, digitális és környezeti adatokat az OpenAI API értelmezi. Név, teljes lelet, gyógyszerlista, szabad szöveges tünetnapló és ételnevek nem kerülnek továbbításra. A riport privát tárhelyen marad, naponta egy automatikus hívás, a meglévő API-egyenlegből. Bármikor kikapcsolható. Csak saját profilodhoz adj hozzájárulást.'))return;
 void dh16Run('enable',p);
}
async function dh17SaveKey(){
 var p=dh2Profile(),api=dh16Auth(p),field=el('dh17Key'),button=el('dh17Save');
 if(!api||!field||!button)return;
 var token=field.value.trim();
 if(!/^sk-[A-Za-z0-9_-]{20,512}$/.test(token)){var hint=el('dh17KeyHint');if(hint)hint.textContent='Ellenőrizd a projektkulcs formátumát.';return}
 field.value='';button.disabled=true;
 var epoch=dh3Epoch,key=dh3Key(p,day());
 try{
  var result=await api.request('/functions/v1/sho-lena2',{method:'POST',data:{action:'setup',profile:p==='monika'?'m':'z',token:token}});
  token='';
  if(epoch!==dh3Epoch||p!==dh2Profile())return;
  if(!result||result.ready!==true||result.error)throw Error(result&&result.error||'A kulcs mentése nem sikerült.');
  delete dh3Errors[key];
  await dh16Run('status',p);
 }catch(e){if(epoch===dh3Epoch&&p===dh2Profile()){dh3Errors[key]='A projektkulcs mentése nem sikerült. Ellenőrizd, majd próbáld újra.';render()}}
 finally{token='';if(button.isConnected)button.disabled=false}
}
function dh16Controls(p,key){
 var state=dh16States[key],busy=dh3Busy[key],api=dh16Auth(p);
 if(!api)return '<button id="dh16Login" class="dh312Btn secondary" type="button">Privát riport · Vault belépés</button>';
 if(busy)return '<p class="dh312Meta" role="status">✧ MD Léna napi értékelése készül…</p>';
 if(!state)return '<button id="dh16Check" class="dh312Btn secondary" type="button">AI-riport állapotának ellenőrzése</button>';
 if(!state.enabled)return '<button id="dh3Generate" class="dh312Btn secondary" type="button">✧ Automatikus napi AI-riport engedélyezése</button>';
 var a=state.report;
 if(state.keyReady===false&&!a?.answer)return '<div class="dh17KeyBox"><b>API-kulcs szükséges</b><p>A napi riport engedélyezve van, de ehhez a Health Vault-belépéshez még nincs elmentett OpenAI projektkulcs. A meglévő projektkulcsodat itt egyszer megadhatod. Nincs új előfizetés.</p><input id="dh17Key" type="password" autocomplete="off" spellcheck="false" placeholder="OpenAI projektkulcs" aria-label="OpenAI projektkulcs"><button id="dh17Save" type="button" class="dh312Btn secondary">Biztonságos mentés és riport</button><small id="dh17KeyHint" role="status"></small><button id="dh16Disable" type="button" class="dh312Btn secondary">Automatikus riport kikapcsolása</button></div>';
 var canRetry=a&&a.attempts<2&&(a.status!=='generating'||Date.now()-Date.parse(a.updated_at)>=120000);
 return '<div class="dh16Controls"><span>● Automatikus napi riport aktív</span>'+(canRetry?'<button id="dh16Retry" type="button">↻ '+(a.answer?'Újraértékelés':'Újrapróbálás')+'</button>':'')+'<button id="dh16Disable" type="button">Kikapcsolás</button></div>';
}
function dh18Narrative(text,name){
 var parts=String(text||'').trim().split(/\n\s*\n/).filter(Boolean);
 function style(t){return esc(t).replace(/\*\*([^*\n]{1,140})\*\*/g,'<strong>$1</strong>')}
 return '<div class="dh5ReportText dh18Narrative"><p class="dh18Greeting">Szia, '+esc(name)+'! <span aria-hidden="true">😊</span></p>'+parts.map(function(t){return '<p>'+style(t)+'</p>'}).join('')+'</div>';
}
function dh18PersonalControls(p,key){
 var a=dh16States[key];if(!a||!a.enabled||!dh16Auth(p))return '';
 return '<details class="dh18Preferences"><summary>✧ Személyre szabás</summary><p>Étel- és italnevek: '+(a.foodNames?'engedélyezve':'csak összesített értékek')+'. <button id="dh18Food" type="button" class="dh18TextBtn">'+(a.foodNames?'Kikapcsolás':'Ételnevek engedélyezése')+'</button></p><p>Egyéni szív-, allergia- és egyéb figyelők: '+(a.monitoringEnabled?a.monitoringCount+' központilag engedélyezett téma':'nincs napi hozzájárulás vagy központi szinkron')+'. <button id="dh18Factors" type="button" class="dh18TextBtn">Beállítások</button></p><small>Csak a kiválasztott figyelési témák, nem teljes lelet, gyógyszerlista vagy személyes megjegyzés.</small></details>';
}
function dh16Archive(p){
 var state=dh16States[dh3Key(p,day())];
 if(!dh16Auth(p)||!state||!state.enabled)return '<p class="dh312Meta">A privát AI-riportok csak engedélyezett, bejelentkezett profilban olvashatók.</p>';
 var rows=Array.isArray(state.archive)?state.archive:[];
 return rows.length?rows.map(function(a){return '<details class="dh16ArchiveEntry"><summary>'+esc(a.report_date)+'</summary><p class="dh5ReportText">'+esc(a.answer)+'</p></details>'}).join(''):'<p class="dh312Meta">Még nincs korábbi mentett napi AI-riport.</p>';
}

function dh2PersonalHtmlLegacy(env){
 var p=dh2Profile();if(!p)return '<div class="dh312Card"><h2>🧠 Daily Health Intelligence 2.0</h2><p>Válassz személyes profilt a napi áttekintéshez.</p></div>';
 var c=null;try{c=window.hhGetLenaHealthContext289&&window.hhGetLenaHealthContext289(p)}catch(_){}
 var f=read('hh-nutrition-PREVIEW-v592-'+p,null),r=dh4Report(p,c,f,env,Date.now()),name=p==='monika'?'Mónika':'Zsolt';
 var theme=p==='monika'?'#dca494':'#bccce0';
 r.trend=r.trend||dh3Trend(p,c,Date.now());var key=dh3Key(p,r.date),note=dh3Notes[key],busy=dh3Busy[key];
 return '<div class="dh312Card" id="dh2Personal" style="border-top:2px solid '+theme+'"><h2>🧠 '+esc(name)+' · Daily Health Intelligence 2.0</h2>'+
 '<div class="dh3Narrative" style="border:1px solid '+theme+'66;border-radius:13px;padding:13px;margin:9px 0;line-height:1.6"><b>🩺 Rebel Léna Doctor · '+esc(name)+'</b><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(note||('Szia, '+name+'! '+dh3Narrative(r)))+'</p><p class="dh312Meta">'+(note?'AI-értelmezés a jóváhagyott összesített pillanatképből.':'Helyi, adatvezérelt reggeli összefoglaló; nem AI-hívás.')+'</p>'+(note?'':'<button id="dh3Generate" class="dh312Btn" type="button" '+(busy?'disabled':'')+'>'+(busy?'Léna elemzi az adatokat…':'🧠 Személyes AI-riport készítése')+'</button><p class="dh312Meta">Egyedi hozzájárulás után, a meglévő API-kulccsal. Nincs automatikus új hívás.</p>')+'<p id="dh3Status" role="status" class="dh312Meta">'+esc(dh3Errors[key]||'')+'</p></div>'+
 '<p><b>'+esc(name)+',</b> a mai személyes áttekintésben '+r.coverage+' / '+r.rows.length+' területen van használható adat.</p>'+
 '<p class="dh312Meta">Helyi, profilspecifikus adatösszesítő · tegnapi nap és mai adatok. Ez az adatlefedettség, nem egészségpontszám.</p>'+
 '<details><summary>📊 A riport mögötti adatok és források</summary><div class="dh312List">'+r.rows.map(function(a){return '<div><b style="color:inherit">'+(a.has?'● ':'○ ')+esc(a.title)+'</b><p style="margin:5px 0">'+esc(a.value)+'</p><small>'+esc(a.detail)+'</small></div>'}).join('')+'</div></details>'+
 '<h3>🎯 Mai teendők</h3><div class="dh312List">'+r.actions.map(function(a){return '<div>'+esc(a)+'</div>'}).join('')+'</div>'+
 '<button id="dh2Refresh" class="dh312Btn secondary" type="button">↻ Személyes adatok újraolvasása</button>'+
 '<p class="dh312Meta">Helyi és engedélyezett privát források. A részletes klinikai adatokat nem küldjük az AI-nak; az összesített AI-értelmezés külön jóváhagyással kérhető. Nem orvosi értékelés.</p></div>';
}

function dh5Disclosure(id,title,content){return '<details class="dh5Disclosure" id="'+id+'"><summary>'+esc(title)+'</summary><div class="dh5DetailBody">'+content+'</div></details>'}
function dh2PersonalHtml(env,warn,warningHtml){
 var p=dh2Profile(),ui=window.HH_DAILY_BOARD_V5;
 if(!p||!ui)return dh2PersonalHtmlLegacy(env);
 var c=null;try{c=window.hhGetLenaHealthContext289&&window.hhGetLenaHealthContext289(p)}catch(_){}
 var f=read('hh-nutrition-PREVIEW-v592-'+p,null),r=dh4Report(p,c,f,env,Date.now()),name=p==='monika'?'Mónika':'Zsolt';
 r.trend=r.trend||dh3Trend(p,c,Date.now());var key=dh3Key(p,r.date),note=dh3Notes[key],busy=dh3Busy[key];
 var actions=r.actions.filter(function(a){return !a.startsWith('A saját, korábban meghatározott')&&!(r.rows[7]&&r.rows[7].has&&a.startsWith('Ellenőrizd az éjszakai'))});
 var report='<section class="dh5Report" id="dh5Report" aria-label="Személyes napi összefoglaló">'+
 '<div class="dh5PortraitFrame"><img class="dh5Portrait" src="./assets/rebel-lena-doctor.webp" alt="MD Léna – virtuális egészségügyi asszisztens"></div><header class="dh5ReportHead"><div><h2>MD Léna</h2><small>'+esc(name)+' · Napi összefoglaló és kiértékelés</small></div></header>'+
 (note?dh18Narrative(note,name):'<p class="dh5ReportText">'+esc('Szia, '+name+'! '+dh3Narrative(r))+'</p>')+
 (!note&&warn&&warn.length?'<div class="dh5Actions"><h3>⚠ Figyelmet érdemel</h3>'+warningHtml+'</div>':'')+
 (!note&&actions.length?'<div class="dh5Actions"><h3>✧ Mai prioritások</h3>'+actions.map(function(a){return '<div class="dh5Action">'+esc(a)+'</div>'}).join('')+'</div>':'')+
 (note&&warn&&warn.length?'<button type="button" class="dh18TextBtn dh18LiveLink" data-dh5-panel="dh5Environment">🌿 Aktuális környezeti jelzések és források</button>':'')+
 '<div class="dh5DataTools">'+dh16Controls(p,key)+'</div>'+dh18PersonalControls(p,key)+
 '<p id="dh3Status" role="status" class="dh312Meta">'+esc(dh3Errors[key]||'')+'</p>'+
 '<p class="dh312Meta">'+(note?'Mentett AI-értékelés · a napi adatpillanatkép alapján.':'Helyi adatösszefoglaló (nem AI-riport). Az automatikus AI-értékelés külön engedélyezhető.')+' Nem orvosi értékelés.</p></section>';
 var evidence='<p class="dh312Meta">'+r.coverage+' / '+r.rows.length+' adatcsoportban van használható adat. Ez adatlefedettség, nem egészségpontszám. A hiányzó érték nem nulla.</p>'+
 '<div class="dh5DataTools"><button id="dh2Refresh" class="dh312Btn secondary" type="button">↻ Személyes adatok újraolvasása</button></div>'+
 '<div class="dh312List">'+r.rows.map(function(a,index){return '<div data-dh5-evidence="'+index+'"><b>'+(a.has?'● ':'○ ')+esc(a.title)+'</b><p style="margin:5px 0">'+esc(a.value)+'</p><small>'+esc(a.detail)+'</small></div>'}).join('')+'</div>'+
 '<p class="dh312Meta">Helyi és engedélyezett privát források. A részletes klinikai adatokat nem küldjük az AI-nak.</p>';
 return '<section id="dh5Board" aria-label="Daily Health dashboard">'+ui.board(r,env,dh4Context(p,c,dh4Sources[p],Date.now()))+'</section>'+report+dh5Disclosure('dh5Evidence','▥ Részletes adatok és trendek',evidence);
}

async function dh2Refresh(){
 var p=dh2Profile();if(!p)return;
 var b=el('dh2Refresh');if(b){b.disabled=true;b.textContent='Újraolvasás…'}
 try{await Promise.all([dh4Read(p),typeof window.hhRefreshLenaHealthContext289==='function'?window.hhRefreshLenaHealthContext289(p,'daily-health-intelligence'):null])}catch(_){}
 if(dh2Profile()===p){render();if(dh16Auth(p))void dh16Run('status',p);}
}

function render(){
 ensureStrip();var page=ensurePage(),box=el('dh312Content');if(!box)return;
 var x=context(),warn=interpret(x),p=prefs();
 var owner=dh2Profile(),previousOwner=page.dataset.dh360Profile,opened=previousOwner===owner?Array.from(box.querySelectorAll('details.dh5Disclosure[open]')).map(function(n){return n.id}):[];page.dataset.dh360Profile=owner||'none';var pname=owner==='monika'?'Mónika':owner==='zsolt'?'Zsolt':'Profil';var dn=el('dh5ProfileName'),di=el('dh5ProfileInitial'),dd=el('dh5DateText');if(dn)dn.textContent=pname;if(di)di.textContent=owner?pname[0]:'–';var sw=el('dh5ProfileSwitch');if(sw){var target=owner==='monika'?'Zsolt':'Mónika';sw.setAttribute('aria-label','Profilváltás '+target+' profiljára');sw.title='Váltás: '+target;}if(dd)dd.textContent=dh13DateLabel(new Date());
 var available=!!(x.weather.available||x.air.available||(x.infection.available&&!x.infection.stale));
 archive(x,warn);
 var pRows=personalHtml(warn,x);
 var detail=warn.length?warn.map(function(v){return '<div class="dh312Warn '+esc(v.level)+'"><b>'+esc(v.title)+'</b><p>'+esc(v.body)+'</p></div>'}).join(''):'<p>🟢 Nincs kiemelt jelzés a most elérhető adatokból. Ez nem jelenti azt, hogy minden kockázat kizárható.</p>';
 var d=day();
 var validAi=aiCurrent&&aiCurrent.schema==='healthhub.daily-health-ai-public/1'&&aiCurrent.date===day()&&aiCurrent.brief;
 var ab=validAi?aiCurrent.brief:null;
 var aiBlock=ab?
  '<p><b>'+esc(ab.headline)+'</b></p><p>'+esc(ab.overview)+'</p><p>'+esc(ab.attention)+'</p>'+
  '<div class="dh312List">'+(Array.isArray(ab.tips)?ab.tips:[]).map(function(t){return '<div>💡 '+esc(t)+'</div>'}).join('')+'</div>'+
  '<p class="dh312Meta">Bizonytalanságok: '+esc(ab.uncertainty)+'</p>'+
  '<p class="dh312Meta">Valódi AI-összefoglaló, kizárólag nyilvános környezeti adatokból. Személyes kórtörténet nem került az AI-hoz.</p>':
  '<p class="dh312Meta">A mai AI-összefoglaló még nem érhető el. A környezeti elemzés szabályalapú változata továbbra is működik.</p>';
 var disclaimer='A környezeti figyelmeztetések automatikusan készülnek, a külön jelzett AI-szöveg valós modellhívás eredménye lehet. Nem diagnózis. Gyógyszert ne kezdjetek, ne emeljetek és ne módosítsatok ilyen jelzés alapján.';

 var environment='<div class="dh312Card"><h2>Környezeti tényezők</h2><div class="dh312List">'+sourceInfo(x).map(function(v){return '<div>'+v+'</div>'}).join('')+'</div><p class="dh312Meta">'+esc(x.source)+'</p></div>'+
 '<div class="dh312Card"><h2>Figyelmeztetések és javaslatok</h2>'+detail+'</div>'+
 '<div class="dh312Card"><h2>Egyéni környezeti emlékeztetők</h2>'+pRows+'<p class="dh312Meta">A személyes emlékeztetők csak külön bekapcsolás után jelennek meg; orvosi utasítást nem helyettesítenek.</p></div>'+
 '<div class="dh312Card"><h2>Nyilvános környezeti AI-összefoglaló</h2>'+aiBlock+'</div>'+
 '<div class="dh312Card"><h2>Beállítások és kutatás</h2><div class="dh5DataTools"><button id="dh312OpenSettings" class="dh312Btn" type="button">⚙ Egyéni beállítások</button><button id="dh312Ask" class="dh312Btn" type="button">✧ Elemzés Lénával</button><button id="dh312Refresh" class="dh312Btn secondary" type="button">↻ Környezeti adatok frissítése</button></div><p class="dh312Meta">Külön indítható elemzés és jóváhagyás. A heti járványügyi jelentés nem egyéni fertőzési kockázat.</p></div>';
 var history='<div class="dh312Card"><h2>MD Léna · Mentett napi AI-riportok</h2>'+dh16Archive(owner)+'</div><div class="dh312Card"><h2>Korábbi környezeti AI-jelentések</h2><div id="hhPrivateDailyAi321"><p>Bejelentkezés után megjelennek az engedélyezett személyes jelentések.</p></div></div>'+
 '<div class="dh312Card"><h2>Korábbi környezeti helyzetképek</h2><p class="dh312Meta">'+(read(ARCHIVE,[]).slice(1,8).map(function(v){return esc(v.date)+' · '+v.warningCount+' figyelmeztetés'}).join('<br>')||'Az archívum most indul.')+'</p><p class="dh312Foot">'+disclaimer+'</p></div>';
 var ui=window.HH_DAILY_BOARD_V5;
 box.outerHTML='<div id="dh312Content"><div class="dh5Shell">'+(ui?ui.nav():'')+'<main class="dh5Main">'+dh2PersonalHtml(x,warn,detail)+dh5Disclosure('dh5Environment','✧ Összefüggések és környezet',environment)+dh5Disclosure('dh5Archive','▤ Riportarchívum',history)+'</main></div></div>';
 opened.forEach(function(id){var n=el(id);if(n)n.open=true});
 if(ui)ui.bind(page);

 if(window.HH_PRIVATE_DAILY_AI_V321)window.HH_PRIVATE_DAILY_AI_V321.mount(el('hhPrivateDailyAi321'));
 var dh2Button=el('dh2Refresh');if(dh2Button)dh2Button.onclick=dh2Refresh;
 var dh3Button=el('dh3Generate');if(dh3Button)dh3Button.onclick=dh3Generate;
 var dh16Login=el('dh16Login');if(dh16Login)dh16Login.onclick=function(){var api=window.HH_DAILY_HEALTH_SYNC_V319;if(api&&api.openLogin)api.openLogin()};
 var dh16Check=el('dh16Check');if(dh16Check)dh16Check.onclick=function(){void dh16Run('status')};
 var dh17Save=el('dh17Save');if(dh17Save)dh17Save.onclick=dh17SaveKey;
 var dh18Food=el('dh18Food');if(dh18Food)dh18Food.onclick=function(){var p=dh2Profile(),s=dh16States[dh3Key(p,day())];if(!s)return;if(s.foodNames){void dh16Run('food_opt_out',p);return}if(window.confirm('A napi AI-riportban engedélyezed a saját profilod naplózott étel- és italneveinek, mennyiségeinek és időpontjainak OpenAI API-n keresztüli feldolgozását? A hozzájárulás bármikor visszavonható. Nem továbbítunk ételfotót vagy szabad szöveges megjegyzést. Csak a saját profilodra engedélyezd.'))void dh16Run('food_opt_in',p)};
 var dh18Factors=el('dh18Factors');if(dh18Factors)dh18Factors.onclick=function(){if(typeof window.hhOpenDailyHealthSettings317==='function')window.hhOpenDailyHealthSettings317()};
 var dh16Retry=el('dh16Retry');if(dh16Retry)dh16Retry.onclick=function(){if(window.confirm('Új AI-értékelést kérsz? Ez egy új API-hívás, a napi mentett riportot siker esetén felülírja.')){var p=dh2Profile();void (async function(){await dh4Read(p);if(p===dh2Profile())await dh16Run('retry',p)})()}};
 var dh16Disable=el('dh16Disable');if(dh16Disable)dh16Disable.onclick=function(){if(window.confirm('Kikapcsolod az automatikus AI-adatküldést ezen a profilon?'))void dh16Run('disable')};
 el('dh312OpenSettings').onclick=function(){
  if(typeof window.hhOpenDailyHealthSettings317==='function')window.hhOpenDailyHealthSettings317();
  else window.alert('Az egészségügyi beállítások még betöltés alatt vannak.');
 };
 el('dh312Ask').onclick=function(){
  if(typeof window.hhOpenLenaSmart299!=='function'){alert('Az Ask Léna jelenleg nem érhető el.');return}
  window.hhOpenLenaSmart299();
  var q=el('hhSQ299');
  if(q){
   var privateOptIn=window.HH_DAILY_HEALTH_SETTINGS_V317&&window.HH_DAILY_HEALTH_SETTINGS_V317.promptContext(dh2Profile());
   q.value='Kérlek, értelmezd a mai környezeti tényezőket a HealthHubban. Ellenőrizd a friss forrásokat és jelezd a bizonytalanságokat. Mai nyilvános figyelmeztetések: '+warn.map(function(v){return v.title.replace(/[^\p{L}\p{N}\s]/gu,'')}).join(', ')+'. '+(privateOptIn||'Személyes egészségügyi adatokat még nem engedélyeztem.')+' Ne állíts fel diagnózist, ne javasolj gyógyszeradag módosítást. Kérdezz vissza az egyéni tünetekről.';
  }
 };
 el('dh312Refresh').onclick=async function(){
  this.disabled=true;this.textContent='Frissítés…';
  try{
   if(window.HH_ENVIRONMENT_V1&&window.HH_ENVIRONMENT_V1.refresh)await window.HH_ENVIRONMENT_V1.refresh();
   if(window.HH_INFECTION_WATCH_V1&&window.HH_INFECTION_WATCH_V1.refresh)await window.HH_INFECTION_WATCH_V1.refresh(true);
  }catch(e){console.warn('Daily Health refresh',e)}
  render();
 };
 var teaser=el('dh312Teaser');
 if(teaser)teaser.textContent=!available?'Jelenleg nincs friss adat':warn.length?warn.length+' tényező figyelmet érdemel · Zsolt és Mónika':'Mai környezeti helyzet · Zsolt és Mónika';
}
function openPage(){
 var page=ensurePage();
 // Route directly to Daily Health instead of toggling Home on and immediately off.
 if(typeof window.show==='function')window.show(PAGE);
 if(!page.classList.contains('on')){
  document.querySelectorAll('.page').forEach(function(node){node.classList.remove('on')});
  page.classList.add('on');
 }
 ['navTimelineBar','navHomeBar','navDetailBar'].forEach(function(id){var n=el(id);if(n)n.style.display='none'});
 // Daily Health shares the same persistent five-button navigation as HealthRadar.
 var healthNav=el('navHealthBar');if(healthNav)healthNav.style.display='grid';
 window.scrollTo(0,0);
 render();
 if(dh2Profile())void dh2Refresh();
}
async function load(force){
 if(loading)return loading;
 loading=(async function(){
  try{
   var url=REPORT+'?d='+encodeURIComponent(day())+(force?'&t='+Date.now():'');
   var r=await fetch(url,{cache:'no-store'});
   if(!r.ok)throw new Error('Daily Health HTTP '+r.status);
   var j=await r.json();current=publicSnap(j);
   if(!current)console.info('Daily Health public source not yet current: using live environmental data.');
  }catch(e){console.warn('Daily Health public snapshot',e);current=null}
  render();
 })().finally(function(){loading=null});
 return loading;
}
async function loadAi(){
 try{
  var response=await fetch(AI_REPORT+'?d='+encodeURIComponent(day()),{cache:'no-store'});
  if(!response.ok){aiCurrent=null;return}
  var value=await response.json();
  aiCurrent=value&&value.schema==='healthhub.daily-health-ai-public/1'&&
   value.date===day()&&value.brief&&
   ['headline','overview','attention','uncertainty'].every(function(k){return typeof value.brief[k]==='string'})&&
   Array.isArray(value.brief.tips)?value:null;
 }catch(e){aiCurrent=null;console.info('Daily Health AI will use safe fallback',e)}
 render();
}
function init(){
 window.addEventListener('healthhub:infection-updated',function(){var p=el(PAGE);if(p&&p.classList.contains('on'))render();});
 styles();ensurePage();ensureStrip();
 // Delegation survives a Home DOM replacement; a direct per-element listener does not.
 document.addEventListener('click',function(e){
  var button=e.target&&e.target.closest&&e.target.closest('#'+STRIP);
  if(!button)return;
  e.preventDefault();e.stopPropagation();
  openPage();
 },true);
 render();load(false);loadAi();
 var home=el('home');
 if(home&&window.MutationObserver){
  observer=new MutationObserver(function(){if(!el(STRIP))ensureStrip()});
  observer.observe(home,{childList:true,subtree:true});
 }
 var lastDay=day();
 setInterval(function(){ensureStrip();if(day()!==lastDay){lastDay=day();load(false);var p=el(PAGE);if(p&&p.classList.contains('on'))void dh2Refresh()}},60000);
 window.addEventListener('healthhub:environment-updated',function(){render()});
 window.addEventListener('healthhub:central-auth-changed',function(){dh3Epoch++;dh4Epoch++;dh4Sources={};dh4Loading={};dh3Notes={};dh3Busy={};dh3Errors={};dh16States={};dh16Loading={};render();var page=el(PAGE);if(page&&page.classList.contains('on'))void dh2Refresh()});
 window.addEventListener('healthhub:profile-changed',function(){render();var page=el(PAGE);if(page&&page.classList.contains('on'))void dh2Refresh()});
 window.addEventListener('focus',function(){load(false);loadAi();var p=el(PAGE);if(p&&p.classList.contains('on')&&dh16Auth(dh2Profile()))void dh2Refresh()});
 document.addEventListener('visibilitychange',function(){if(!document.hidden){load(false);loadAi()}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.HH_DAILY_HEALTH_V312={open:openPage,render:render,getContext:context,getAlerts:interpret,refresh:function(){return Promise.all([load(true),loadAi()])},getPublic:function(){return current},getPublicAI:function(){return aiCurrent}};
})();
