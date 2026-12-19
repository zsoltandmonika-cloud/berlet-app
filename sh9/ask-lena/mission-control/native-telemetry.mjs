// Import-only, browser-local Native Performance Telemetry view. No API, upload, or data sharing.
export function normalizeReport(r){
 const integer=v=>Number.isSafeInteger(v)&&v>=0;
 const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 if(!r||!integer(r.runs)||!integer(r.completed)||!integer(r.failed)||!integer(r.cancelled)||!integer(r.within25s)||r.completed+r.failed+r.cancelled!==r.runs||r.within25s>r.completed||!r.metrics||typeof r.metrics!=='object')throw Error('Invalid report');
 const cleanStat=x=>{
  if(!x||!integer(x.n)||x.n>r.completed)throw Error('Invalid metric');
  const o={n:x.n};for(const k of ['p50','p90','min','max']){if(x.n===0?x[k]!==null:!num(x[k]))throw Error('Invalid metric');o[k]=x[k]}
  if(x.n&&(o.min>o.p50||o.p50>o.p90||o.p90>o.max))throw Error('Invalid metric order');return o;
 };
 const metrics={};
 for(const k of ['bridgeTotal','firstText','textSeconds','mediaTail','authSeconds','modelCheckSeconds','webCalls','images'])if(r.metrics[k])metrics[k]=cleanStat(r.metrics[k]);
 if(!metrics.bridgeTotal||metrics.bridgeTotal.n!==r.completed)throw Error('Missing total timing');
 const byRevision=[];
 for(const [revision,g] of Object.entries(r.byRevision||{})){
  if(!/^(?:[a-f0-9]{7,40}|unknown)$/.test(revision)||!g||!integer(g.runs)||!integer(g.completed)||!integer(g.failed)||!integer(g.cancelled)||g.completed+g.failed+g.cancelled!==g.runs)throw Error('Invalid revision');
  const total=cleanStat(g.bridgeTotal);if(total.n!==g.completed)throw Error('Invalid revision sample');
  byRevision.push({revision,runs:g.runs,completed:g.completed,failed:g.failed,cancelled:g.cancelled,total});
 }
 if(byRevision.length&&byRevision.reduce((a,g)=>a+g.runs,0)!==r.runs)throw Error('Invalid revision count');
 return {runs:r.runs,completed:r.completed,failed:r.failed,cancelled:r.cancelled,within25s:r.within25s,metrics,byRevision};
}
const dict={
 hu:{title:'Native Performance Telemetry',source:'Adatforrás: helyi Native Pilot riport · kézi import',pending:'Automatikus privát szinkron: nincs csatlakoztatva.',load:'Telemetria-riport betöltése (.json)',empty:'Még nincs importált mérési adat.',bad:'Nem megfelelő Native telemetria-riport. Nem került betöltésre.',loaded:'Importálva (nem élő adat)',runs:'Keresések',success:'Sikeres',failed:'Hibás',cancelled:'Megszakított',target:'25 mp-en belül (szerveridő)',median:'P50',p90:'P90',total:'Teljes szerveridő',first:'Első szöveg',text:'Teljes szöveg',media:'Média utóideje',auth:'Autentikáció',model:'Modell ellenőrzés',web:'Webhívások',images:'Képek',rev:'Verziók',clear:'Importált adatok elfelejtése',note:'A riport numerikus adatokat tartalmaz. Nincs kérdés, válasz vagy felhős feltöltés. A 25 mp célérték nem böngészős renderidő.'},
 en:{title:'Native Performance Telemetry',source:'Source: local Native Pilot report · manual import',pending:'Automatic private sync: not connected.',load:'Import telemetry report (.json)',empty:'No measurements imported.',bad:'Invalid Native telemetry report. Not imported.',loaded:'Imported (not live)',runs:'Searches',success:'Completed',failed:'Failed',cancelled:'Cancelled',target:'Within 25 s (server time)',median:'P50',p90:'P90',total:'Total server time',first:'First text',text:'Full text',media:'Media tail',auth:'Authentication',model:'Model check',web:'Web calls',images:'Images',rev:'Revisions',clear:'Forget imported data',note:'Numeric report only. No prompts, answers or cloud upload. The 25 s target is not browser render time.'}
};
const root=typeof document!=='undefined'?document.getElementById('native-telemetry-panel'):null;
if(root){
 let data=null,state='empty',importedAt=null;
 const el=id=>document.getElementById(id);
 const tr=()=>dict[document.documentElement.lang==='en'?'en':'hu'];
 const locale=()=>document.documentElement.lang==='en'?'en-US':'hu-HU';
 const fmt=(v,unit='')=>v===null||v===undefined?'—':new Intl.NumberFormat(locale(),{maximumFractionDigits:2}).format(v)+unit;
 const make=(tag,label)=>{const n=document.createElement(tag);n.textContent=label;return n};
 function render(){
  const t=tr();for(const n of root.querySelectorAll('[data-nt]'))n.textContent=t[n.dataset.nt];
  el('nt-state').textContent=t[state]+(state==='loaded'&&importedAt?' · '+new Intl.DateTimeFormat(locale(),{dateStyle:'short',timeStyle:'short'}).format(importedAt):'');
  const kpis=el('nt-kpis'),rows=el('nt-results');kpis.replaceChildren();rows.replaceChildren();el('nt-clear').disabled=!data;
  if(!data)return;
  for(const [label,value] of [['runs',data.runs],['success',data.completed],['failed',data.failed],['cancelled',data.cancelled],['target',data.within25s+'/'+data.completed]]){
   const tile=make('div','');tile.className='metric';tile.append(make('span',t[label]),make('strong',String(value)));kpis.append(tile);
  }
  for(const [key,label,unit] of [['bridgeTotal','total',' s'],['firstText','first',' s'],['textSeconds','text',' s'],['mediaTail','media',' s'],['authSeconds','auth',' s'],['modelCheckSeconds','model',' s'],['webCalls','web',''],['images','images','']]){
   const m=data.metrics[key];if(!m)continue;
   const line=make('p','');line.className='empty-note';line.append(make('strong',t[label]+' · '),document.createTextNode(t.median+' '+fmt(m.p50,unit)+' / '+t.p90+' '+fmt(m.p90,unit)+' (n='+m.n+')'));rows.append(line);
  }
  if(data.byRevision.length){rows.append(make('h2',t.rev));for(const g of data.byRevision){const n=make('p',g.revision+' · '+g.completed+'/'+g.runs+' · '+t.median+' '+fmt(g.total.p50,' s')+' / '+t.p90+' '+fmt(g.total.p90,' s'));n.className='empty-note';rows.append(n)}}
 }
 let ticket=0;
 el('nt-file').addEventListener('change',async e=>{
  const id=++ticket;
  const file=e.target.files?.[0];if(!file)return;
  try{if(file.size>2*1024*1024)throw Error('too large');const parsed=normalizeReport(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));if(id!==ticket)return;data=parsed;state='loaded';importedAt=new Date()}
  catch{if(id!==ticket)return;data=null;state='bad';importedAt=null}
  finally{if(id===ticket){el('nt-file').value='';render()}}
 });
 el('nt-clear').addEventListener('click',()=>{ticket++;data=null;state='empty';importedAt=null;el('nt-file').value='';render()});
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 render();
}
