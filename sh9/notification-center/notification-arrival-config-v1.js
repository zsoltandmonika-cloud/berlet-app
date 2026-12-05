/* Smart Arrival configuration v1 · local per-profile drafts.
 * No scheduler, location, push subscription, or server activation is performed.
 * Existing BKK static patterns supply exact route/direction/stop identifiers. */
(function(w,d){
'use strict';
const LIMIT=10,TITLE_LIMIT=80,MESSAGE_LIMIT=240,KEY='sho-arrival-drafts-v1-',FEED='../../healthhub/guardian/bkk-network-v806.json';
const modes={bus:'Busz',tram:'Villamos',trolleybus:'Troli',trolley:'Troli',subway:'Metró',rail:'Vasút',ferry:'Hajó'};
function catalog(raw){
 if(raw?.schemaVersion!==1||!Array.isArray(raw.routes))return [];
 const map=new Map();
 for(const r of raw.routes){
  if(typeof r?.id!=='string'||typeof r.mode!=='string'||!['0','1'].includes(String(r.direction))||!Array.isArray(r.stops)||!r.id||r.id.length>20)continue;
  const key=r.mode+':'+r.id+':'+r.direction;
  if(map.has(key))continue;
  const stops=[],seen=new Set(),counts=new Map();
  for(const s of r.stops){if(!Array.isArray(s)||typeof s[0]!=='string'||typeof s[1]!=='string'||!s[0]||!s[1]||seen.has(s[0]))continue;seen.add(s[0]);counts.set(s[1],(counts.get(s[1])||0)+1);stops.push({id:s[0],name:s[1]})}
  if(!stops.length)continue;
  map.set(key,{key,routeKey:r.mode+':'+r.id,route:r.id,mode:r.mode,direction:Number(r.direction),headsign:String(r.headsign||'').slice(0,120),stops:stops.map(s=>({...s,label:counts.get(s.name)>1?s.name+' · '+s.id:s.name}))});
 }
 return [...map.values()].sort((a,b)=>a.route.localeCompare(b.route,'hu',{numeric:true})||a.direction-b.direction||a.mode.localeCompare(b.mode));
}
function plain(s,max){
 if(typeof s!=='string')return '';
 return Array.from(s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim()).slice(0,max).join('');
}
function notificationText(x){
 const r=plain(x?.routeLabel||x?.routeKey?.split(':').pop()||'Járat',80);
 const stop=plain(x?.stopName||x?.stopId||'Kiválasztott megálló',150);
 const approach=x?.trigger==='approach';
 return {title:plain(x?.customTitle,TITLE_LIMIT)||'🚌 '+r+' · '+(approach?'Közeledik':'Megérkezett'),
 body:plain(x?.customMessage,MESSAGE_LIMIT)||(approach?r+' közeledik a megállóhoz: '+stop+'.':r+' megérkezett ide: '+stop+'.')};
}
function normalize(x){
 if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(x.id))return null;
 const str=(s,n)=>typeof s==='string'?s.slice(0,n):'';
 return {id:x.id,routeKey:str(x.routeKey,50),direction:x.direction===1?1:0,stopId:str(x.stopId,50),routeLabel:str(x.routeLabel,80),headsign:str(x.headsign,120),stopName:str(x.stopName,150),trigger:x.trigger==='approach'?'approach':'arrival',repeat:['once','weekdays','daily'].includes(x.repeat)?x.repeat:'once',date:/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')?x.date:'',start:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.start||'')?x.start:'07:00',end:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.end||'')?x.end:'08:00',sound:x.sound!==false,requested:x.requested===true,customTitle:plain(x.customTitle,TITLE_LIMIT),customMessage:plain(x.customMessage,MESSAGE_LIMIT)};
}
function load(storage,profile){try{const list=JSON.parse(storage.getItem(KEY+profile)||'[]');if(!Array.isArray(list))return [];const seen=new Set();return list.map(normalize).filter(x=>x&&!seen.has(x.id)&&seen.add(x.id)).slice(0,LIMIT)}catch{return []}}
function save(storage,profile,list){try{storage.setItem(KEY+profile,JSON.stringify(list));return true}catch{return false}}
function validate(x,rows){
 const r=rows.find(y=>y.routeKey===x.routeKey&&y.direction===x.direction),stop=r?.stops.find(y=>y.id===x.stopId);
 if(!r||!stop)return 'Válassz ellenőrzött járatot, irányt és megállót.';
 if(!x.start||!x.end||x.start===x.end)return 'Adj meg eltérő kezdő és záró időpontot.';
 if(x.repeat==='once'&&!x.date)return 'Az egyszeri figyeléshez válassz dátumot.';
 if(x.repeat==='once'){const t=new Date(x.date+'T'+x.start+':00');if(!Number.isFinite(t.getTime())||t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')!==x.date)return 'Érvénytelen dátum.'}
 return '';
}
if(typeof module==='object'&&module.exports)module.exports={catalog,normalize,load,save,validate,notificationText,plain,LIMIT,TITLE_LIMIT,MESSAGE_LIMIT};
if(!w||!d)return;
const $=id=>d.getElementById(id);
const panel=$('ncArrivalV1'),list=$('ncArrivalListV1'),form=$('ncArrivalFormV1'),status=$('ncArrivalStatusV1'),add=$('ncArrivalAddV1');
if(!panel||!list||!form||!status||!add)return;
const fields={route:$('ncArrivalRouteV1'),direction:$('ncArrivalDirectionV1'),stop:$('ncArrivalStopV1'),trigger:$('ncArrivalTriggerV1'),repeat:$('ncArrivalRepeatV1'),date:$('ncArrivalDateV1'),start:$('ncArrivalStartV1'),end:$('ncArrivalEndV1'),sound:$('ncArrivalSoundV1'),requested:$('ncArrivalRequestedV1'),customTitle:$('ncArrivalCustomTitleV1'),customMessage:$('ncArrivalCustomMessageV1')};
const profile=()=>{try{return w.localStorage.getItem('hh-profile')==='m'?'monika':'zsolt'}catch{return 'zsolt'}};
let current=profile(),rows=[],flight=null,editing=null;
function tell(s){status.textContent=s}
function node(tag,text){const n=d.createElement(tag);if(text)n.textContent=text;return n}
function options(select,items,placeholder){select.replaceChildren();if(placeholder){const o=node('option',placeholder);o.value='';select.append(o)}for(const [value,label] of items){const o=node('option',label);o.value=value;select.append(o)}}
function routes(){return [...new Map(rows.map(r=>[r.routeKey,r])).values()].map(r=>[r.routeKey,r.route+' · '+(modes[r.mode]||r.mode)])}
function directionOptions(wanted){options(fields.direction,rows.filter(r=>r.routeKey===fields.route.value).map(r=>[String(r.direction),r.headsign||'Irány '+r.direction]),'Válassz irányt');if(wanted!==undefined)fields.direction.value=String(wanted);stopOptions()}
function stopOptions(wanted){const r=rows.find(r=>r.routeKey===fields.route.value&&String(r.direction)===fields.direction.value);options(fields.stop,(r?.stops||[]).map(s=>[s.id,s.label]),'Válassz megállót');if(wanted)fields.stop.value=wanted}
function preview(){
 const r=rows.find(r=>r.routeKey===fields.route.value&&String(r.direction)===fields.direction.value);
 const s=r?.stops.find(s=>s.id===fields.stop.value);
 const info=notificationText({routeLabel:r?r.route+' · '+(modes[r.mode]||r.mode):'',stopName:s?.label,trigger:fields.trigger.value,customTitle:fields.customTitle.value,customMessage:fields.customMessage.value});
 $('ncArrivalPreviewTitleV1').textContent=info.title;
 $('ncArrivalPreviewBodyV1').textContent=info.body;
 $('ncArrivalMessageCountV1').textContent=Array.from(fields.customMessage.value).length+' / '+MESSAGE_LIMIT;
}
function render(){
 const items=load(w.localStorage,current);list.replaceChildren();$('ncArrivalProfileV1').textContent=(current==='monika'?'Mónika':'Zsolt')+' · '+items.length+'/'+LIMIT+' konfiguráció';
 add.disabled=items.length>=LIMIT;
 if(!items.length){list.append(node('p','Még nincs járatfigyelés beállítva.'));return}
 for(const x of items){
  const card=node('article');card.className='nc-arrival-card';
  const head=node('div');head.className='nc-arrival-head';
  const title=node('strong',(x.routeLabel||x.routeKey||'Járat')+' · '+(x.stopName||x.stopId||'Megálló'));head.append(title);
  const pill=node('span',x.requested?'🟠 Előkészítve':'⚪ Kikapcsolt terv');pill.className='nc-arrival-pill';head.append(pill);card.append(head);
  card.append(node('p',x.headsign+' · '+(x.trigger==='arrival'?'Érkezés':'Közeledés')+' · '+(x.repeat==='once'?x.date:x.repeat==='weekdays'?'Hétköznap':'Naponta')+' · '+x.start+'–'+x.end+(x.end<x.start?' (+1 nap)':'')+' · '+(x.sound?'Hang':'Néma')));
  const message=notificationText(x),sample=node('div');sample.className='nc-arrival-message-preview';
  sample.append(node('strong',message.title),node('p',message.body));card.append(sample);
  const controls=node('div');controls.className='nc-arrival-actions';
  const edit=node('button','Szerkesztés');edit.type='button';edit.addEventListener('click',()=>open(x));
  const toggle=node('button',x.requested?'Terv kikapcsolása':'Terv bekapcsolása');toggle.type='button';toggle.addEventListener('click',()=>change(x.id,y=>({...y,requested:!y.requested})));
  const del=node('button','Törlés');del.type='button';del.addEventListener('click',()=>{if(w.confirm('Törlöd ezt a járatfigyelési tervet?'))change(x.id,()=>null)});
  controls.append(edit,toggle,del);card.append(controls);list.append(card);
 }
}
function change(id,fn){if(profile()!==current){switchProfile();return}const items=load(w.localStorage,current).map(x=>x.id===id?fn(x):x).filter(Boolean);if(save(w.localStorage,current,items)){render();tell('Helyi terv mentve. Háttérfigyelés nem indult.')}else tell('A mentés nem sikerült.')}
async function getCatalog(){
 if(rows.length)return true;
 if(flight)return flight;
 flight=(async()=>{try{const r=await w.fetch(FEED,{cache:'default'});if(!r.ok)throw Error('catalog');rows=catalog(await r.json());if(!rows.length)throw Error('catalog');return true}catch{return false}finally{flight=null}})();
 return flight;
}
function today(){const t=new Date();return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')}
function close(){editing=null;form.hidden=true}
async function open(x){
 const target=current;add.disabled=true;tell('BKK megállólista betöltése…');const ok=await getCatalog();
 if(target!==current||profile()!==target){switchProfile();return}
 add.disabled=load(w.localStorage,current).length>=LIMIT;
 if(!ok){tell('A BKK megállólista nem elérhető. Próbáld újra.');return}
 editing=x?.id||null;options(fields.route,routes(),'Válassz járatot');fields.route.value=x?.routeKey||'bus:260';directionOptions(x?.direction??1);stopOptions(x?.stopId||'F00630');
 fields.trigger.value=x?.trigger||'arrival';fields.repeat.value=x?.repeat||'once';fields.date.value=x?.date||today();fields.start.value=x?.start||'07:00';fields.end.value=x?.end||'08:00';fields.sound.checked=x?.sound!==false;fields.requested.checked=x?.requested===true;fields.date.disabled=fields.repeat.value!=='once';fields.customTitle.value=x?.customTitle||'';fields.customMessage.value=x?.customMessage||'';preview();form.hidden=false;tell('A megadott konfiguráció helyi terv. A szerveroldali aktiválás még nem elérhető.');
}
fields.route.addEventListener('change',()=>{directionOptions();preview()});fields.direction.addEventListener('change',()=>{stopOptions();preview()});fields.stop.addEventListener('change',preview);fields.trigger.addEventListener('change',preview);
fields.customTitle.addEventListener('input',preview);fields.customMessage.addEventListener('input',preview);
fields.repeat.addEventListener('change',()=>{fields.date.disabled=fields.repeat.value!=='once'});
form.addEventListener('submit',e=>{
 e.preventDefault();if(profile()!==current){switchProfile();return}
 const items=load(w.localStorage,current),r=rows.find(r=>r.routeKey===fields.route.value&&String(r.direction)===fields.direction.value),s=r?.stops.find(s=>s.id===fields.stop.value);
 if(!r||!s){tell('Válassz járatot, irányt és megállót.');return}
 if(!editing&&items.length>=LIMIT){tell('Legfeljebb '+LIMIT+' konfiguráció menthető.');return}
 const id=editing||w.crypto.randomUUID();const x=normalize({id,routeKey:r.routeKey,direction:r.direction,stopId:s.id,routeLabel:r.route+' · '+(modes[r.mode]||r.mode),headsign:r.headsign,stopName:s.label,trigger:fields.trigger.value,repeat:fields.repeat.value,date:fields.date.value,start:fields.start.value,end:fields.end.value,sound:fields.sound.checked,requested:fields.requested.checked,customTitle:fields.customTitle.value,customMessage:fields.customMessage.value});
 const error=validate(x,rows);if(error){tell(error);return}
 const next=editing?items.map(y=>y.id===editing?x:y):[...items,x];
 if(save(w.localStorage,current,next)){close();render();tell('Helyi terv mentve. Háttérfigyelés nem indult.')}else tell('A mentés nem sikerült.');
});
function switchProfile(){const next=profile();if(next===current)return;current=next;close();render();tell('A kiválasztott profil helyi konfigurációi.')}
add.addEventListener('click',()=>open(null));$('ncArrivalCancelV1').addEventListener('click',close);
w.addEventListener('sh9:profilechange',switchProfile);w.addEventListener('storage',switchProfile);w.addEventListener('focus',switchProfile);
render();
})(typeof window==='undefined'?null:window,typeof document==='undefined'?null:document);
