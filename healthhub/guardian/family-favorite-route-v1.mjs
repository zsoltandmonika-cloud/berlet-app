/* Independent, profile-local favorite corridor. No mutations to Smart Match, GPS,
 * Smart Arrival, provider configuration, or BKK planner engine. */
import "./guardian-bkk-timetable-shards-v1172.js";
import "./bkk-smart-delay-v1.js";
const ROOT=new URL("./",import.meta.url);
const BKK="BKK Zrt., CC BY 4.0";
const STOP_B="Bécsi út / Vörösvári út",STOP_M="Mester utca / Könyves Kálmán körút",STOP_H="Haller utca / Mester utca",STOP_K="Kocsis Sándor út";
export const DEFAULTS={
 out:{title:"Home → Dávid & Anna II.",walk:5,safety:2,finish:7,start:"06:00",end:"22:00",legs:[
  {line:"260",mode:"bus",from:STOP_K,to:STOP_B,headsign:"Óbudai rendelőintézet",transfer:0},
  {line:"1",mode:"tram",from:STOP_B,to:STOP_M,headsign:"Kelenföld vasútállomás M",transfer:5},
  {line:"2B",mode:"tram",from:STOP_M,to:STOP_H,headsign:"Jászai Mari tér",transfer:5}]},
 back:{title:"Dávid & Anna → Home II.",walk:7,safety:2,finish:5,start:"06:00",end:"22:00",legs:[
  {line:"2B",mode:"tram",from:STOP_H,to:STOP_M,headsign:"P.erzsébet, Pacsirtatelep",transfer:0},
  {line:"1",mode:"tram",from:STOP_M,to:STOP_B,headsign:"Bécsi út / Vörösvári út",transfer:5},
  {line:"260",mode:"bus",from:STOP_B,to:STOP_K,headsign:"Harsánylejtő",transfer:5}]}
};
const copy=x=>JSON.parse(JSON.stringify(x));
const fold=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const minutes=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)?Number(x.slice(0,2))*60+Number(x.slice(3)):NaN;
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
export function valid(x){return !!x&&typeof x.title==="string"&&x.title.trim().length>0&&x.title.length<=80&&integer(x.walk,0,45)&&integer(x.finish,0,45)&&integer(x.safety,0,20)&&minutes(x.start)<minutes(x.end)&&Array.isArray(x.legs)&&x.legs.length>=1&&x.legs.length<=5&&x.legs.every((l,i)=>l&&/^[A-Za-z0-9-]{1,12}$/.test(l.line)&&["bus","tram","metro","trolley","hev"].includes(l.mode)&&[l.from,l.to].every(s=>typeof s==="string"&&s.trim().length>0&&s.length<=120)&&fold(l.from)!==fold(l.to)&&typeof l.headsign==="string"&&l.headsign.length<=100&&integer(l.transfer,0,30)&&(i!==0||l.transfer===0));}
export function load(storage,profile,dir){if(!["z","m"].includes(profile)||!DEFAULTS[dir])throw Error("Érvénytelen profil vagy irány");try{const x=JSON.parse(storage.getItem("sho-family-favorite-ii-v1-"+profile+"-"+dir)||"null");if(valid(x))return x;}catch(_){}return copy(DEFAULTS[dir]);}
export function save(storage,profile,dir,x){if(!["z","m"].includes(profile)||!DEFAULTS[dir]||!valid(x))throw Error("Hibás útvonalsablon");const key="sho-family-favorite-ii-v1-"+profile+"-"+dir;storage.setItem(key,JSON.stringify(x));if(storage.getItem(key)!==JSON.stringify(x))throw Error("Mentés nem igazolható");}
const fmt=new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dayFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"});
export function day(ms){const p=Object.fromEntries(dayFmt.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
const clock=ms=>fmt.format(new Date(ms));
export function wall(date,time){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(minutes(time)))throw Error("Hibás dátum vagy időpont");const target=Date.parse(date+"T"+time+":00Z");if(!Number.isFinite(target))throw Error("Hibás időpont");let n=target;for(let i=0;i<3;i++){const actual=Date.parse(day(n)+"T"+clock(n)+":00Z");n+=target-actual;}if(day(n)!==date||clock(n)!==time)throw Error("Nem létező helyi időpont");return n;}
export function stopPairs(network,leg){
 const out=new Set();
 for(const r of network.routes||[]){if(r.id!==leg.line||r.mode!==leg.mode||leg.headsign&&!fold(r.headsign).includes(fold(leg.headsign)))continue;
  const stops=r.stops||[];for(let i=0;i<stops.length-1;i++){if(fold(stops[i][1])!==fold(leg.from))continue;for(let j=i+1;j<stops.length;j++)if(fold(stops[j][1])===fold(leg.to))out.add(stops[i][0]+"|"+stops[j][0]);}
 }return out;
}
export function departures(trips,leg,pairs,date,start,end){
 const out=new Map();for(const t of trips){if(t.line!==leg.line||t.mode!==leg.mode)continue;const s=t.stops;
  for(let i=0;i<s.length-1;i++){if(s[i][3]===1)continue;for(let j=i+1;j<s.length;j++){if(s[j][4]===1||!pairs.has(s[i][0]+"|"+s[j][0]))continue;
   const depart=s[i][2]*60000,arrive=s[j][1]*60000;if(depart<start||depart>=end||day(depart)!==date||arrive<=depart)continue;
   const key=depart+"|"+s[i][0];if(!out.has(key)||arrive<out.get(key).arrive)out.set(key,{depart,arrive,stopId:s[i][0],line:leg.line,mode:leg.mode,from:leg.from,to:leg.to});break;}
  }
 }return [...out.values()].sort((a,b)=>a.depart-b.depart);
}
export function chooseJourney(lists,legs,earliest,walk,safety,finish){
 for(const first of lists[0]||[]){if(first.depart<(earliest+(walk+safety)*60000))continue;const chosen=[first];for(let i=1;i<lists.length;i++){const next=lists[i].find(x=>x.depart>=chosen.at(-1).arrive+legs[i].transfer*60000);if(!next)break;chosen.push(next);}
  if(chosen.length===lists.length)return {legs:chosen,leave:first.depart-(walk+safety)*60000,arrival:chosen.at(-1).arrive+finish*60000};}
 return null;
}
async function schedule(config,date,firstOnly){
 const api=window.HH_BKK_TIMETABLE_SHARDS_V1172,baseUrl=new URL("bkk-timetable-v1172/",ROOT).href;
 const legs=firstOnly?config.legs.slice(0,1):config.legs;
 const [manifest,res]=await Promise.all([api.loadManifest({baseUrl}),fetch(new URL("bkk-network-v806.json",ROOT),{cache:"no-store"})]);
 if(!manifest||!manifest.days.includes(date)||!res.ok)throw Error("A kiválasztott nap hiteles BKK-menetrendje nem elérhető.");
 const network=await res.json();if(network.schemaVersion!==1||network.source!==BKK||!Array.isArray(network.routes)||Date.parse(network.generatedAt)>Date.now()+60000||Date.now()-Date.parse(network.generatedAt)>36*3600000||!Number.isFinite(Date.parse(network.generatedAt)))throw Error("A BKK megállóhálózat nem ellenőrizhető.");
 const plans=[{legs:legs.map(l=>({line:{id:l.line,mode:l.mode}}))}];
 const ids=api.resolveRouteIds(plans,manifest);
 for(const l of legs){if(!ids.some(id=>manifest.routes[id].shortName===l.line&&manifest.routes[id].mode===l.mode))throw Error(l.line+" · nem található egyértelmű menetrendi járat.");}
 const result=await api.loadForPlans(plans,{mode:"depart",at:wall(date,"12:00")},{manifest});
 if(result.failedCount||!result.requestedCount)throw Error("A BKK menetrendi fájlok ellenőrzése sikertelen.");
 const start=wall(date,config.start),end=wall(date,config.end);
 return legs.map(l=>{const pairs=stopPairs(network,l);if(!pairs.size)throw Error(l.line+" · a megállópár/irány a jelenlegi BKK-hálózatban nem található.");return departures(result.trips,l,pairs,date,start,end);});
}
// Read only the existing Family Guard prediction cache; never start a new poller.
function readLive(row,now){
 try{const x=JSON.parse(localStorage.getItem("hh-bkk-smart-match-fyi-v937")||"null"),stamp=Date.parse(x?.generatedAt||"");
  if(x?.schemaVersion!==1||x.source!==BKK||!Array.isArray(x.rows)||x.rows.length>1800||!Number.isFinite(stamp)||stamp>now+10000||now-stamp>90000)return null;
  const rows=x.rows.filter(p=>p&&p.asOf===x.generatedAt&&p.routeKey===row.mode+":"+row.line&&Number.isSafeInteger(p.scheduledMs)&&Number.isSafeInteger(p.predictedMs)&&Number.isInteger(p.delaySeconds)&&p.delaySeconds>=-1800&&p.delaySeconds<=7200&&Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)<=30000&&p.predictedMs>=now-180000&&p.predictedMs<=now+7200000);
  return window.HH_BKK_SMART_DELAY_V1?.matchStopPrediction(rows,row.mode+":"+row.line,row.stopId,row.depart,now)||null;
 }catch(_){return null}
}
function mount(){
 const host=document.getElementById("shoFamilyFavoriteII");if(!host)return;
 const firstOnly=host.dataset.mode==="match";
 const profile=()=>{const p=firstOnly?new URLSearchParams(location.search).get("profile"):null;if(p==="m"||p==="z")return p;const saved=localStorage.getItem("hh-profile");return saved==="m"||saved==="z"?saved:firstOnly?"m":"z";};
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;};
 const actions=el("div",null,"sfv1-actions"),dialog=el("dialog",null,"sfv1-dialog");dialog.setAttribute("aria-label","Dávidék kedvenc útvonalai");host.append(actions,dialog);
 let dir="out",owner=null,config=null,generation=0,timer=null;
 const button=(label,fn)=>{const b=el("button",label,"sfv1-btn");b.type="button";b.onclick=fn;return b;};
 const stop=()=>{generation++;clearInterval(timer);timer=null;};
 const close=()=>{stop();dialog.close();};dialog.addEventListener("close",stop);
 const input=(label,value,type="text",max=120)=>{const w=el("label",label),i=el("input");i.type=type;i.value=value;if(type==="number"){i.min="0";i.max=String(max);i.step="1";}else i.maxLength=max;w.append(i);return [w,i];};
 function open(d){
  stop();dir=d;owner=profile();config=load(localStorage,owner,dir);if(!dialog.open)dialog.showModal();render();
 }
 function render(){
  dialog.replaceChildren();const head=el("div",null,"sfv1-actions");
  head.append(el("strong",config.title),button("⇄ Irányváltás",()=>open(dir==="out"?"back":"out")),button("✕ Bezárás",close));dialog.append(head,el("p",(owner==="m"?"Mónika":"Zsolt")+" · "+(firstOnly?"Csak az első jármű indulását figyeljük":"Teljes útvonal · aktuális BKK-menetrend")));
  const summary=el("p",config.legs.map(l=>l.line).join(" → "),"sfv1-lines");dialog.append(summary);const itinerary=el("ol",null,"sfv1-itinerary");for(const l of config.legs)itinerary.append(el("li",l.line+" · "+l.from+" → "+l.to));dialog.append(itinerary);
  const grid=el("div",null,"sfv1-grid"),[dl,di]=input("Dátum",day(Date.now()),"date"),[tl,ti]=input("Indulás legkorábban",clock(Date.now()),"time");grid.append(dl,tl);dialog.append(grid);
  const output=el("div","Válassz időpontot, majd indítsd a keresést.","sfv1-result");output.setAttribute("role","status");dialog.append(output);
  for(const field of [di,ti])field.addEventListener("change",()=>{stop();output.textContent="Új időpont kiválasztva. Indítsd újra a keresést.";});
  async function search(){
   stop();const token=generation,date=di.value,time=ti.value,selected=copy(config);
   if(profile()!==owner){output.textContent="A profil megváltozott. Nyisd meg újra a kedvencet.";return;}
   output.textContent="BKK menetrend ellenőrzése…";
   try{const earliest=wall(date,time),lists=await schedule(selected,date,firstOnly);if(token!==generation||!dialog.open)return;
    const show=()=>{if(token!==generation||!dialog.open)return;const now=Date.now(),at=date===day(now)?Math.max(earliest,now):earliest;const plan=chooseJourney(lists,selected.legs,at,selected.walk,selected.safety,firstOnly?0:selected.finish);
     output.replaceChildren();if(!plan){output.textContent="Nincs további ellenőrzött indulás a megadott időablakban.";return;}
     const a=plan.legs[0];output.append(el("strong","Indulás: "+clock(plan.leave),"sfv1-time"));
     if(firstOnly){const sec=Math.max(0,Math.floor((plan.leave-now)/1000));output.append(el("p",a.line+" · "+a.from+" · "+clock(a.depart)+" · menetrend"),el("p",date===day(now)?Math.floor(sec/60)+" perc "+String(sec%60).padStart(2,"0")+" mp az indulásig":"Kiválasztott napi indulás"),el("small","A további járatok csak tájékoztató jellegűek."));const live=readLive(a,now);output.append(el("p",live?"BKK élő előrejelzés: "+clock(live.predictedMs)+" · "+window.HH_BKK_SMART_DELAY_V1.classify(live.delaySeconds,live.asOf,now).text:"Élő járműjel nem elérhető · menetrendi indulás.","sfv1-live"));}
     else{for(const l of plan.legs)output.append(el("p",l.line+" · "+clock(l.depart)+" "+l.from+" → "+clock(l.arrive)+" "+l.to));output.append(el("strong","Becsült érkezés: "+clock(plan.arrival)),el("small","Hiteles statikus BKK-menetrend; gyaloglási és átszállási idők becslések."));}
    };show();if(firstOnly)timer=setInterval(show,1000);
   }catch(e){if(token===generation)output.textContent=e.message||"Menetrend nem elérhető.";}
  }
  dialog.append(button(firstOnly?"▶ Első járat figyelése":"⌕ Teljes útvonal újratervezése",search));
  const cross=el("a",firstOnly?"🗺 Megnyitás a Smart Tripben":"🧭 Megnyitás a Smart Matchben","sfv1-btn");cross.href=firstOnly?"/berlet-app/sh9/smart-travel/public-transport/smart-trip/?favoriteII="+dir:"/berlet-app/healthhub/guardian/smart-260-connect/?profile="+owner+"&favoriteII="+dir;cross.addEventListener("click",event=>{if(firstOnly&&owner!==(localStorage.getItem("hh-profile")==="m"?"m":"z")){event.preventDefault();output.textContent="A Smart Trip profilját előbb állítsd a megfelelő tulajdonosra.";}});dialog.append(cross);
  const details=el("details"),summaryEdit=el("summary","✎ Útvonal szerkesztése");details.append(summaryEdit);
  const fields=el("div",null,"sfv1-grid");const controls={};
  for(const [key,label,type,max] of [["title","Név","text",80],["walk","Kezdő séta (perc)","number",45],["safety","Indulási tartalék (perc)","number",20],["finish","Utolsó séta (perc)","number",45],["start","Időablak kezdete","time",5],["end","Időablak vége","time",5]]){const [w,i]=input(label,config[key],type,max);controls[key]=i;fields.append(w);}
  details.append(fields);const legs=el("div");details.append(legs);let rows=[];
  const addRow=(l)=>{const block=el("fieldset",null,"sfv1-grid"),legend=el("legend","Járatszakasz");block.append(legend);const row={block};for(const [key,label,type,max] of [["line","Járat","text",12],["from","Felszállóhely","text",120],["to","Leszállóhely","text",120],["headsign","Irány (opcionális)","text",100],["transfer","Átszállási tartalék (perc)","number",30]]){const [w,i]=input(label,l[key],type,max);row[key]=i;block.append(w);}
   const mw=el("label","Járműtípus"),sel=el("select");for(const [v,t] of [["bus","Busz"],["tram","Villamos"],["metro","Metró"],["trolley","Troli"],["hev","HÉV"]]){const o=el("option",t);o.value=v;sel.append(o);}sel.value=l.mode;mw.append(sel);row.mode=sel;block.append(mw,button("↑",()=>move(row,-1)),button("↓",()=>move(row,1)),button("Törlés",()=>{if(rows.length>1){rows=rows.filter(x=>x!==row);block.remove();}}));rows.push(row);legs.append(block);};
  function move(row,n){const i=rows.indexOf(row),j=i+n;if(j<0||j>=rows.length)return;[rows[i],rows[j]]=[rows[j],rows[i]];rows.forEach(x=>legs.append(x.block));}
  config.legs.forEach(addRow);details.append(button("＋ Járatszakasz",()=>{if(rows.length<5)addRow({line:"",from:"",to:"",headsign:"",mode:"tram",transfer:5});}),button("💾 Mentés",()=>{try{if(profile()!==owner)throw Error("Profil megváltozott.");const x={};for(const [k,i] of Object.entries(controls))x[k]=i.type==="number"?Number(i.value):i.value.trim();x.legs=rows.map((r,j)=>({line:r.line.value.trim(),from:r.from.value.trim(),to:r.to.value.trim(),headsign:r.headsign.value.trim(),mode:r.mode.value,transfer:j===0?0:Number(r.transfer.value)}));save(localStorage,owner,dir,x);stop();config=x;render();dialog.querySelector(".sfv1-result").textContent="✓ Kedvenc útvonal mentve.";}catch(e){output.textContent=e.message;}}));dialog.append(details);
  if(firstOnly)void search();
 }
 actions.append(button("⭐ Home → Dávid & Anna II.",()=>open("out")),button("⭐ Dávid & Anna → Home II.",()=>open("back")));
 const requested=new URLSearchParams(location.search).get("favoriteII");if(requested==="out"||requested==="back")open(requested);
 window.addEventListener("storage",e=>{if(e.key==="hh-profile"&&dialog.open)close();});
}
if(typeof document!=="undefined"){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();}
