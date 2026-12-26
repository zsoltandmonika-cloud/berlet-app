// Isolated preview: only synthetic data and local display preferences.
import {createAccount,normalizeRecord,listRecords,COLORS} from './account-model.mjs';
const $=id=>document.getElementById(id);
const root=document.documentElement;
const p=new URLSearchParams(location.search);
const read=(k,f)=>{try{return localStorage.getItem(k)??f}catch{return f}};
const write=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
let owner=(p.get('profile')??read('hh-profile','z'))==='m'?'m':'z';
let lang=p.get('lang')==='en'?'en':'hu',view=['mail','month','agenda','settings'].includes(p.get('view'))?p.get('view'):'mail';
let selection=null,unreadOnly=false,search='',detail=null,day='2026-12-26',month='2026-12';
const t=(hu,en)=>lang==='en'?en:hu;
const locale=()=>t('hu-HU','en-GB');
const fixtureSubjects=[['Ünnepi jókívánságok','Holiday greetings'],['Decemberi összefoglaló','December summary'],['Találkozó visszaigazolása','Meeting confirmation'],['Havi értesítő','Monthly notice'],['Közös program','Shared plans'],['Dokumentum előkészítve','Document prepared'],['Heti áttekintés','Weekly overview'],['Új információ','New information']];
const eventNames=[['Családi program','Family plans'],['Heti tervezés','Weekly planning'],['Közös ebéd','Lunch together'],['Emlékeztető','Reminder'],['Találkozó','Meeting'],['Év végi áttekintés','Year-end review']];
const labels=['Gmail 1','Outlook','Microsoft 365','Gmail 2','Gmail 3'];
const providers=['gmail','outlook','m365','gmail','gmail'];
const prefKey=()=> 'sho-connect-one-preview-v1:'+owner;
function preferences(){
 let raw={};try{raw=JSON.parse(read(prefKey(),'{}'))??{}}catch{}
 const colors=labels.map((_,i)=>typeof raw.colors?.[i]==='string'&&/^#[a-f0-9]{6}$/i.test(raw.colors[i])?raw.colors[i]:COLORS[i]);
 return {colors,notifications:labels.map((_,i)=>raw.notifications?.[i]!==false),visible:labels.map((_,i)=>raw.visible?.[i]!==false),density:['compact','normal','relaxed'].includes(raw.density)?raw.density:'normal',opacity:Number.isFinite(raw.opacity)?Math.max(20,Math.min(100,raw.opacity)):78,font:Number.isFinite(raw.font)?Math.max(90,Math.min(120,raw.font)):100};
}
let prefs=preferences();
function applyPrefs(){
 root.dataset.owner=owner;root.lang=lang;
 root.style.setProperty('--surface-alpha',prefs.opacity/100);
 root.style.setProperty('--font-scale',prefs.font/100);
 root.style.setProperty('--density',{compact:.65,normal:1,relaxed:1.55}[prefs.density]);
 document.querySelector('.co-dock').dataset.qlDockOwner=owner;
}
function save(){write(prefKey(),JSON.stringify(prefs));applyPrefs()}
function el(tag,cls='',content=''){const n=document.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=content;return n}
function button(text,fn,cls='co-tool'){const n=el('button',cls,text);n.type='button';n.onclick=fn;return n}
function accountColor(n,a){n.style.setProperty('--account',a.color);return n}
function accounts(){return labels.map((label,i)=>createAccount({profile:owner,provider:providers[i],id:'demo-'+i,label,color:prefs.colors[i],notifications:prefs.notifications[i],calendarVisible:prefs.visible[i]}))}
function records(kind,aa){
 if(kind==='mail')return fixtureSubjects.map((subject,i)=>normalizeRecord(aa[i%aa.length],kind,{id:'message-'+i,title:subject[lang==='en'?1:0],at:new Date(Date.UTC(2026,11,26-Math.floor(i/3),12-i)).toISOString(),unread:i%3!==2}));
 const dates=['2026-12-26','2026-12-26','2026-12-27','2026-12-29','2026-12-31','2027-01-02'];
 return eventNames.map((subject,i)=>{const hour=String(9+i).padStart(2,'0');return normalizeRecord(aa[i%aa.length],kind,{id:'event-'+i,title:subject[lang==='en'?1:0],start:dates[i]+'T'+hour+':00:00+01:00',end:dates[i]+'T'+String(10+i).padStart(2,'0')+':00:00+01:00'})});
}
const localDate=iso=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
const time=iso=>new Intl.DateTimeFormat(locale(),{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
const dateText=iso=>new Intl.DateTimeFormat(locale(),{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'}).format(new Date(iso+'T00:00:00Z'));
function filtered(kind,aa){return listRecords(records(kind,aa),aa,owner,kind,selection?[selection]:null)}
function chips(aa,onchange){
 const bar=el('div','co-chipbar');bar.setAttribute('aria-label',t('Fiókszűrő','Account filter'));
 const add=(name,key,a)=>{const b=button('',()=>{selection=key;detail=null;onchange()},'co-chip');if(a)b.append(accountColor(el('span','co-dot'),a));b.append(el('span','',name));b.setAttribute('aria-pressed',String(selection===key));bar.append(b)};
 add(t('Összes','All'),null);aa.forEach(a=>add(a.label,a.key,a));return bar;
}
function listItem(r,a,kind){
 const n=button('',()=>{detail=r;render()},'co-item');accountColor(n,a);
 if(kind==='mail')n.dataset.unread=String(r.unread);
 n.append(accountColor(el('span','co-dot'),a));
 const txt=el('div','co-text');txt.append(el('strong','',r.title),el('span','co-secondary',a.label+(kind==='mail'?(r.unread?t(' · Olvasatlan',' · Unread'):''):'')));
 n.append(txt,el('span','co-time',kind==='mail'?time(r.at):time(r.start)+'–'+time(r.end)));return n;
}
function mailView(main,aa){
 const toolbar=el('div','co-toolbar');toolbar.append(el('h2','',t('Beérkezett','Inbox')));
 const toggle=button(t('Olvasatlan','Unread'),()=>{unreadOnly=!unreadOnly;render()},'co-chip');toggle.setAttribute('aria-pressed',String(unreadOnly));toolbar.append(toggle);main.append(toolbar,chips(aa,render));
 const input=el('input','co-search');input.type='search';input.placeholder=t('Keresés a mintalevelekben','Search sample mail');input.setAttribute('aria-label',input.placeholder);input.value=search;main.append(input);
 const list=el('div','co-list');main.append(list);
 function refresh(){
  list.replaceChildren();const rows=filtered('mail',aa).filter(r=>(!unreadOnly||r.unread)&&r.title.toLocaleLowerCase(locale()).includes(search.toLocaleLowerCase(locale())));
  if(!rows.length)list.append(el('p','co-empty',t('Nincs találat','No results')));
  rows.forEach(r=>list.append(listItem(r,aa.find(a=>a.key===r.accountKey),'mail')));
 }
 input.oninput=()=>{search=input.value;refresh()};refresh();
}
function addAgenda(main,aa,rows){
 const list=el('div','co-list');let previous='';
 for(const r of rows){const d=localDate(r.start);if(d!==previous){list.append(el('div','co-agenda-date',dateText(d)));previous=d}list.append(listItem(r,aa.find(a=>a.key===r.accountKey),'calendar'))}
 if(!rows.length)list.append(el('p','co-empty',t('Nincs mintaesemény','No sample events')));
 main.append(list);
}
function monthView(main,aa){
 main.append(chips(aa,render));const rows=filtered('calendar',aa),[year,m]=month.split('-').map(Number);
 const first=new Date(Date.UTC(year,m-1,1)),shift=(first.getUTCDay()+6)%7;
 const toolbar=el('div','co-toolbar');
 const move=delta=>{const d=new Date(Date.UTC(year,m-1+delta,1));month=d.toISOString().slice(0,7);day=month+'-01';render()};
 const prev=button('‹',()=>move(-1));prev.setAttribute('aria-label',t('Előző hónap','Previous month'));
 const next=button('›',()=>move(1));next.setAttribute('aria-label',t('Következő hónap','Next month'));
 toolbar.append(prev,el('div','co-month-title',new Intl.DateTimeFormat(locale(),{timeZone:'UTC',year:'numeric',month:'long'}).format(first)),next);main.append(toolbar);
 const grid=el('div','co-month');
 const weekdays=t(['H','K','Sze','Cs','P','Szo','V'],['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
 weekdays.forEach(s=>grid.append(el('span','co-weekday',s)));
 for(let i=0;i<42;i++){
  const d=new Date(Date.UTC(year,m-1,1-shift+i)),key=d.toISOString().slice(0,10),events=rows.filter(r=>localDate(r.start)===key);
  const cell=button('',()=>{day=key;month=key.slice(0,7);render()},'co-day');cell.dataset.outside=String(d.getUTCMonth()!==m-1);cell.setAttribute('aria-pressed',String(day===key));cell.setAttribute('aria-label',key+' · '+events.length+' '+t('esemény','events'));
  cell.append(el('span','',String(d.getUTCDate())));const dots=el('span','co-dots');
  events.slice(0,5).forEach(r=>dots.append(accountColor(el('span','co-dot'),aa.find(a=>a.key===r.accountKey))));cell.append(dots);grid.append(cell);
 }
 main.append(grid,el('h3','',dateText(day)));addAgenda(main,aa,rows.filter(r=>localDate(r.start)===day));
}
function settings(main,aa){
 main.append(el('h2','',t('Személyre szabás','Personalization')),el('p','co-caption',t('A beállítások csak erre a mintafelületre vonatkoznak.','Settings apply only to this sample preview.')));
 const panel=el('div','co-panel');panel.append(el('h3','',t('Megjelenés','Appearance')));
 function field(label,control){const row=el('div','co-setting'),l=el('label','',label);l.htmlFor=control.id;row.append(l,control);panel.append(row)}
 const select=el('select','co-select');select.id='density';
 for(const [v,hu,en] of [['compact','Kompakt','Compact'],['normal','Normál','Normal'],['relaxed','Tágas','Relaxed']]){const opt=el('option','',t(hu,en));opt.value=v;select.append(opt)}select.value=prefs.density;select.onchange=()=>{prefs.density=select.value;save()};field(t('Sormagasság','Row density'),select);
 for(const [key,hu,en,min,max] of [['opacity','Felület átlátszatlansága','Surface opacity',20,100],['font','Betűméret','Font size',90,120]]){
  const n=el('input');n.id=key;n.type='range';n.min=min;n.max=max;n.step=5;n.value=prefs[key];n.oninput=()=>{prefs[key]=Number(n.value);save();n.setAttribute('aria-valuetext',n.value+'%')};field(t(hu,en),n)
 }
 main.append(panel,el('h3','',t('Fiókonkénti beállítások','Per-account settings')));
 aa.forEach((a,i)=>{
  const box=el('div','co-panel');box.append(el('strong','',a.label));
  for(const [key,hu,en] of [['colors','Fiókszín','Account color'],['notifications','Értesítések (minta)','Notifications (sample)'],['visible','Naptár megjelenítése','Show calendar']]){
   const row=el('div','co-setting'),id='pref-'+key+'-'+i,l=el('label','',t(hu,en)),n=el('input');l.htmlFor=id;n.id=id;
   if(key==='colors'){n.type='color';n.value=prefs.colors[i]}else{n.type='checkbox';n.checked=prefs[key][i]}
   n.oninput=()=>{prefs[key][i]=key==='colors'?n.value:n.checked;save()};row.append(l,n);box.append(row)
  }
  main.append(box)
 });
}
function render(){
 applyPrefs();$('profile').textContent=owner==='m'?'Mónika':'Zsolt';$('language').textContent=lang.toUpperCase();
 $('demoNotice').textContent=t('ELŐNÉZET · KIZÁRÓLAG MINTAADATOK','PREVIEW · SAMPLE DATA ONLY');
 const names={mail:'Mail',month:t('Naptár','Calendar'),agenda:'Agenda',settings:t('Beállítások','Settings')};
 document.querySelectorAll('[data-view]').forEach(n=>{n.querySelector('span').textContent=names[n.dataset.view];n.setAttribute('aria-pressed',String(view===n.dataset.view))});
 for(const [role,hu,en] of [['home','Kezdőlap','Home'],['ask','Kérdezd Lénát','Ask Léna'],['notifications','Értesítések','Notifications']])document.querySelector('[data-ql-dock-role="'+role+'"] span').textContent=t(hu,en);
 const main=$('main'),aa=accounts();main.replaceChildren();main.scrollTop=0;
 if(detail){main.append(button(t('‹ Vissza','‹ Back'),()=>{detail=null;render()}),el('h2','',detail.title));const a=aa.find(a=>a.key===detail.accountKey);main.append(el('p','co-caption',a?.label??''),el('div','co-panel co-detail',t('Szimulált tartalom. Nincs valódi levél, esemény vagy csatlakoztatott fiók.','Synthetic content. No real mail, event or connected account.')));return}
 if(view==='mail')mailView(main,aa);
 else if(view==='month')monthView(main,aa);
 else if(view==='agenda'){main.append(el('h2','','Agenda'),chips(aa,render));addAgenda(main,aa,filtered('calendar',aa))}
 else settings(main,aa);
}
$('profile').onclick=()=>{owner=owner==='m'?'z':'m';prefs=preferences();selection=null;search='';detail=null;unreadOnly=false;render()};
$('language').onclick=()=>{lang=lang==='hu'?'en':'hu';detail=null;render()};
document.querySelectorAll('[data-view]').forEach(n=>n.onclick=()=>{view=n.dataset.view;detail=null;render()});
render();
