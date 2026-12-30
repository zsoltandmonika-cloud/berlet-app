// Browser-safe, read-only Codex allowance view. No credentials, storage, fetch or controls.
// Caller supplies the authenticated owner-runtime snapshot, never a hard-coded balance.
const source='codex-app-server',durations={fiveHour:300,weekly:10080};
const empty=()=>({status:'unknown',remainingPercent:null,usedPercent:null,resetAtMs:null});
const finitePercent=x=>Number.isFinite(x)&&x>=0&&x<=100;
const dateMs=x=>Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;
const creditBalance=x=>typeof x==='string'&&/^\d{1,20}(?:\.\d{1,8})?$/.test(x)?x:null;
export function usageGaugeState(snapshot,now=Date.now()){
 const result={state:'unavailable',observedAt:null,windows:{fiveHour:empty(),weekly:empty()},credits:null};
 if(snapshot?.source!==source||snapshot.status!=='observed'||snapshot.plan!=='plus'||!dateMs(snapshot.observedAt)||snapshot.observedAt>now)return result;
 result.observedAt=snapshot.observedAt;
 if(now-snapshot.observedAt>60000){result.state='stale';return result}
 for(const kind of Object.keys(durations)){
  const w=snapshot.windows?.[kind];
  if(w?.kind!==kind||w.windowDurationMins!==durations[kind]||!finitePercent(w.usedPercent)||!finitePercent(w.remainingPercent)||Math.abs(w.usedPercent+w.remainingPercent-100)>0.000001||!dateMs(w.resetAtMs)||w.resetAtMs<=now)continue;
  const r=w.remainingPercent;
  result.windows[kind]={status:r<=10?'critical':r<=25?'warning':'healthy',remainingPercent:r,usedPercent:w.usedPercent,resetAtMs:w.resetAtMs};
 }
 result.state=Object.values(result.windows).some(w=>w.status!=='unknown')?'observed':'unavailable';
 const c=snapshot.credits;
 if(typeof c?.hasCredits==='boolean'&&typeof c?.unlimited==='boolean'&&creditBalance(c.balance)!==null)result.credits={hasCredits:c.hasCredits,unlimited:c.unlimited,balance:c.balance};
 return result;
}
const fmt=(n,lang)=>new Intl.NumberFormat(lang==='en'?'en-GB':'hu-HU',{maximumFractionDigits:2}).format(Math.floor(n*100)/100)+'%';
const date=(v,lang)=>new Intl.DateTimeFormat(lang==='en'?'en-GB':'hu-HU',{timeZone:'Europe/Budapest',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(v);
const countdown=(v,now,lang)=>{
 const mins=Math.ceil((v-now)/60000),days=Math.floor(mins/1440),hours=Math.floor(mins%1440/60),minutes=mins%60;
 return [days?days+(lang==='en'?'d':'n'):'',hours?hours+(lang==='en'?'h':'ó'):'',minutes+(lang==='en'?'m':'p')].filter(Boolean).join(' ');
};
export function createUsageGauge(document){
 const el=(tag,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;return n};
 const root=el('section','mc-usage-gauge');root.id='mc-codex-premium-usage';root.setAttribute('aria-labelledby','mc-usage-title');
 const header=el('div','mc-usage-header'),title=el('a','mc-usage-title-link'),sourceNote=el('small');title.id='mc-usage-title';title.href='https://chatgpt.com/codex/settings/usage?utm_source=chatgpt.com';title.target='_blank';title.rel='noopener noreferrer';header.append(title,sourceNote);
 const grid=el('div','mc-usage-grid'),details=el('details','mc-usage-details'),summary=el('summary'),detailText=el('div','mc-usage-detail-text');
 const credit=el('small'),note=el('small'),updated=el('small');details.append(summary,detailText,credit,note,updated);root.append(header,grid,details);
 const rows={};
 for(const kind of Object.keys(durations)){
  const box=el('div','mc-usage-window'),label=el('span','mc-usage-label'),number=el('strong','mc-usage-number'),bar=el('progress','mc-usage-bar'),state=el('small','mc-usage-state'),reset=el('small','mc-usage-reset'),used=el('small'),exact=el('small');
  bar.max=100;label.id='mc-usage-label-'+kind;bar.setAttribute('aria-labelledby',label.id);box.append(label,number,bar,state,reset);grid.append(box);
  const detail=el('div','mc-usage-window-detail');detail.append(used,exact);detailText.append(detail);rows[kind]={box,label,number,bar,state,reset,used,exact};
 }
 // Existing surface tokens; cool rose overrides deliberately avoid bronze/brown.
 const style=el('style');style.textContent=`
 .mc-usage-gauge{margin:12px 0;padding:12px;border:1px solid var(--glass-edge,var(--line));border-radius:16px;background:linear-gradient(145deg,var(--glass-top,transparent),var(--glass-bottom,transparent)),var(--surface);color:inherit;min-width:0;box-shadow:0 0 14px var(--glow,transparent)}
 .mc-usage-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 8px;margin-bottom:8px}.mc-usage-header .mc-usage-title-link{font-size:.9rem;font-weight:700;letter-spacing:.045em;color:var(--accent);text-decoration:none}.mc-usage-title-link:hover,.mc-usage-title-link:focus-visible{text-decoration:underline}.mc-usage-title-link:focus-visible{outline:2px solid currentColor;outline-offset:3px}
 .mc-usage-grid,.mc-usage-detail-text{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.mc-usage-window{display:grid;gap:4px;padding:8px;min-width:0;border:1px solid var(--line);border-radius:12px}
 .mc-usage-label,.mc-usage-gauge small{font-size:.72rem;line-height:1.35;overflow-wrap:anywhere;color:var(--muted);display:block}.mc-usage-number{font-variant-numeric:tabular-nums;font-size:clamp(1.3rem,5vw,2rem);line-height:1.1;color:var(--accent)}
 .mc-usage-window[data-status=healthy]{--mc-usage-rag:#78d5aa}.mc-usage-window[data-status=warning]{--mc-usage-rag:#f3cf75}.mc-usage-window[data-status=critical]{--mc-usage-rag:#ff929d}.mc-usage-window[data-status=unknown]{--mc-usage-rag:#9aa3b0}
 .mc-usage-window .mc-usage-state{color:var(--mc-usage-rag)}.mc-usage-bar{accent-color:var(--mc-usage-rag);width:100%;height:8px;margin:2px 0;min-height:0}.mc-usage-bar[hidden]{display:none}
 .mc-usage-details{margin-top:8px;font-size:.8rem}.mc-usage-details summary{cursor:pointer;color:var(--accent)}.mc-usage-details[open] .mc-usage-detail-text{margin:8px 0}.mc-usage-details[open] small{margin-top:3px}
 body[data-theme=rose] .mc-usage-gauge{--accent:#f6d5e5;--line:#7b586e;--muted:#e2cbd8;--surface:#29252f;--glass-edge:#9c7389;--glass-top:rgba(239,185,217,.10);--glass-bottom:rgba(196,128,171,.04);--glow:rgba(227,157,205,.12)}
 `;root.prepend(style);
 function update(snapshot,{lang='hu',now=Date.now()}={}){
  const en=lang==='en',tr=(hu,english)=>en?english:hu,data=usageGaugeState(snapshot,now);
  title.textContent='CODEX PREMIUM · '+tr('KERET','USAGE')+' ↗';
  title.title=tr('Codex Usage Dashboard megnyitása új lapon','Open Codex Usage Dashboard in a new tab');
  sourceNote.textContent=data.state==='observed'?tr('Élő szolgáltatói adat','Live provider reading'):data.state==='stale'?tr('Elavult adat','Stale data'):tr('Nem elérhető','Unavailable');
  summary.textContent=tr('Részletes keretadatok','Usage details');
  for(const kind of Object.keys(rows)){
   const r=rows[kind],w=data.windows[kind],name=kind==='fiveHour'?tr('5 órás','5-hour'):tr('Heti','Weekly');
   r.label.textContent=name+' · '+tr('fennmaradó','remaining');r.box.dataset.status=w.status;
   r.number.textContent=w.remainingPercent===null?'—':fmt(w.remainingPercent,lang);
   r.bar.hidden=w.remainingPercent===null;if(!r.bar.hidden)r.bar.value=w.remainingPercent;else r.bar.removeAttribute('value');
   r.state.textContent=({healthy:tr('Rendben','Healthy'),warning:tr('Tartalék','Reserve'),critical:tr('Kritikus','Critical'),unknown:tr('Nincs friss adat','No fresh data')})[w.status];
   r.reset.textContent=w.resetAtMs===null?tr('Reset: ismeretlen','Reset: unknown'):tr('Reset múlva: ','Reset in: ')+countdown(w.resetAtMs,now,lang);
   r.used.textContent=name+' · '+tr('Felhasznált: ','Used: ')+(w.usedPercent===null?'—':fmt(w.usedPercent,lang));
   r.exact.textContent=tr('Reset: ','Reset: ')+(w.resetAtMs===null?'—':date(w.resetAtMs,lang)+' · Budapest');
  }
  credit.textContent=tr('Vásárolt kreditek: ','Purchased credits: ')+(data.credits?.unlimited===true?tr('korlátlan','unlimited'):data.credits?.balance??'—');
  note.textContent=tr('Az előfizetési keret más ChatGPT-funkciókkal közös lehet. Az API-egyenleg külön adat.','Plan allowance may be shared with other ChatGPT features. API balance is separate.');
  updated.textContent=tr('Forrás: Codex app-server · Frissítve: ','Source: Codex app-server · Updated: ')+(data.observedAt===null?'—':date(data.observedAt,lang)+' · Budapest');
  return data;
 }
 update(null);return {root,update};
}
