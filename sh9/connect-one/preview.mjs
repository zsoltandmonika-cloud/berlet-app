// Isolated preview: only synthetic data and local display preferences.
import {createAccount,normalizeRecord,listRecords,COLORS} from './account-model.mjs';
import {createWidgetConfig,normalizeWidgetConfigs,widgetPresentation,WIDGET_TYPES} from './widget-model.mjs';
import {exportWidgetSample,importWidgetSample} from './widget-transfer.mjs';
import {notificationPreference} from './notification-policy.mjs';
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
 return {colors,notifications:labels.map((_,i)=>raw.notifications?.[i]!==false),notificationDetails:labels.map((_,i)=>notificationPreference({...raw.notificationDetails?.[i],enabled:raw.notifications?.[i]!==false})),visible:labels.map((_,i)=>raw.visible?.[i]!==false),density:['compact','normal','relaxed'].includes(raw.density)?raw.density:'normal',opacity:Number.isFinite(raw.opacity)?Math.max(20,Math.min(100,raw.opacity)):78,font:Number.isFinite(raw.font)?Math.max(90,Math.min(120,raw.font)):100};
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
function widgetStudio(main,aa){
 const key='sho-connect-one-widget-preview-v1:'+owner;
 let raw;try{raw=JSON.parse(read(key,'null'))}catch{}
 let widgets=normalizeWidgetConfigs(owner,aa,raw??WIDGET_TYPES.map(type=>({id:'demo-'+type,profile:owner,type})));
 const names={mail:'Mail',month:t('Havi naptár','Month calendar'),agenda:'Agenda',combined:t('Mail + Agenda','Mail + Agenda')};
 const saveWidgets=()=>write(key,JSON.stringify(widgets));
 const section=el('section','co-widget-studio');
 section.append(el('h3','',t('Widget Studio · előnézet','Widget Studio · preview')),el('p','co-caption',t('Önálló beállítások widgetenként. Nem telepített Android-widgetek.','Independent per-widget settings. Not installed Android widgets.')));
 const addBar=el('div','co-toolbar'),select=el('select','co-select');select.setAttribute('aria-label',t('Widget típusa','Widget type'));
 WIDGET_TYPES.forEach(type=>{const option=el('option','',names[type]);option.value=type;select.append(option)});
 const add=button(t('+ Widget','+ Widget'),()=>{if(widgets.length>=20)return;const id='demo-'+crypto.randomUUID();widgets.push(createWidgetConfig(owner,aa,{id,profile:owner,type:select.value}));saveWidgets();render()});
 addBar.append(select,add);section.append(addBar);
 for(const w of widgets){
  const box=el('div','co-panel co-widget-config'),bar=el('div','co-toolbar');
  bar.append(el('strong','',names[w.type]),button(t('Törlés','Remove'),()=>{widgets=widgets.filter(x=>x.id!==w.id);saveWidgets();render()}));box.append(bar);
  const surface=el('div','co-widget-preview');box.append(surface);
  let cfg=w;
  function paint(){
   const data=widgetPresentation({profile:owner,accounts:aa,records:[...records('mail',aa),...records('calendar',aa)],config:cfg,date:'2026-12-26',authorized:true});
   surface.replaceChildren();surface.style.setProperty('--widget-opacity',cfg.opacity/100);surface.style.setProperty('--widget-font',cfg.font/100);surface.dataset.frame=String(cfg.showFrame);
   if(['mail','combined'].includes(cfg.type))surface.append(el('strong','',t('Mail · olvasatlan: ','Mail · unread: ')+data.unread));
   function rows(list,kind){
    for(const r of list){const line=el('div','co-widget-row');line.style.setProperty('--account',r.color);line.append(el('span','',r.title??(kind==='mail'?t('Levél','Message'):t('Esemény','Event'))),el('small','',r.label+' · '+time(kind==='mail'?r.at:r.start)));surface.append(line)}
   }
   rows(data.mail,'mail');
   if(['agenda','combined'].includes(cfg.type))surface.append(el('strong','','Agenda'));
   rows(data.agenda,'calendar');
   if(cfg.type==='month'){
    const grid=el('div','co-widget-month');const weekdays=cfg.firstDay==='mon'?t(['H','K','Sze','Cs','P','Szo','V'],['M','T','W','T','F','S','S']):t(['V','H','K','Sze','Cs','P','Szo'],['S','M','T','W','T','F','S']);
    weekdays.forEach(s=>grid.append(el('small','',s)));
    for(const d of data.days){const cell=el('div','co-widget-day',String(d.day));cell.dataset.outside=String(d.outside);const dots=el('div','co-dots');d.colors.forEach(color=>{const dot=el('span','co-dot');dot.style.setProperty('--account',color);dots.append(dot)});cell.append(dots);grid.append(cell)}surface.append(grid);
   }
  }
  function change(patch){cfg=createWidgetConfig(owner,aa,{...cfg,...patch});widgets=widgets.map(x=>x.id===cfg.id?cfg:x);saveWidgets();paint()}
  function field(label,control){const row=el('div','co-setting'),l=el('label','',label);l.htmlFor=control.id;row.append(l,control);box.append(row)}
  for(const [prop,hu,en,min,max] of [['opacity','Háttér átlátszatlansága','Background opacity',0,100],['font','Betűméret','Font size',85,130],['maxRows','Sorok száma','Rows',2,12],['days','Agenda napjai','Agenda days',1,31]]){
   if(prop==='days'&&!['agenda','combined'].includes(cfg.type)||prop==='maxRows'&&cfg.type==='month')continue;
   const n=el('input');n.id=cfg.id+'-'+prop;n.type='range';n.min=min;n.max=max;n.step=prop==='opacity'||prop==='font'?5:1;n.value=cfg[prop];n.oninput=()=>{change({[prop]:Number(n.value)});n.setAttribute('aria-valuetext',n.value+(prop==='opacity'||prop==='font'?'%':''))};field(t(hu,en),n);
  }
  for(const [prop,hu,en] of [['showFrame','Keret','Frame'],['showTitles','Tárgy és eseménynév látható','Show subjects and event names'],['unreadOnly','Csak olvasatlan','Unread only']]){
   if(prop==='unreadOnly'&&!['mail','combined'].includes(cfg.type)||prop==='showTitles'&&cfg.type==='month')continue;
   const n=el('input');n.id=cfg.id+'-'+prop;n.type='checkbox';n.checked=cfg[prop];n.onchange=()=>change({[prop]:n.checked});field(t(hu,en),n);
  }
  if(cfg.type==='month'){const n=el('select','co-select');n.id=cfg.id+'-firstDay';for(const [v,hu,en] of [['mon','Hétfő','Monday'],['sun','Vasárnap','Sunday']]){const opt=el('option','',t(hu,en));opt.value=v;n.append(opt)}n.value=cfg.firstDay;n.onchange=()=>change({firstDay:n.value});field(t('Hét kezdete','First weekday'),n)}
  const accountBox=el('div','co-widget-accounts');accountBox.append(el('h3','',t('Fiókok','Accounts')));
  for(const a of aa){const label=el('label','co-widget-account'),n=el('input');n.type='checkbox';n.checked=cfg.accountKeys===null||cfg.accountKeys.includes(a.key);n.onchange=()=>{const set=new Set(cfg.accountKeys??aa.map(x=>x.key));if(n.checked)set.add(a.key);else set.delete(a.key);change({accountKeys:[...set]})};label.append(n,accountColor(el('span','co-dot'),a),el('span','',a.label));accountBox.append(label)}box.append(accountBox);
  const transfer=el('details','co-panel');transfer.append(el('summary','',t('Android beállításátvitel','Android settings transfer')));
  transfer.append(el('p','co-caption',t('Csak mintabeállítások, nincs személyes adat. Másold át az Android widget beállításaiba, vagy illeszd be az onnan kapott kódot.','Sample settings only, no personal data. Copy into Android widget settings, or paste a code from Android.')));
  const code=el('textarea','co-transfer');code.rows=3;code.maxLength=512;code.setAttribute('aria-label',t('Widget beállításkód','Widget settings code'));
  const status=el('p','co-caption');status.setAttribute('role','status');
  transfer.append(code,button(t('Exportálás','Export'),()=>{try{code.value=exportWidgetSample(owner,aa,cfg);code.focus();code.select();status.textContent=t('A kód kijelölve, másolható.','Code selected, ready to copy.')}catch{status.textContent=t('Exportálási hiba','Export failed')}}),button(t('Importálás','Import'),()=>{try{const next=importWidgetSample(owner,aa,cfg.id,code.value.trim());widgets=widgets.map(x=>x.id===cfg.id?next:x);saveWidgets();render()}catch{status.textContent=t('Érvénytelen kód vagy eltérő profil.','Invalid code or different profile.')}}),status);box.append(transfer);
  const colorBox=el('div','co-widget-accounts');colorBox.append(el('h3','',t('Widget egyéni színei','Widget custom colors')));
  for(const a of aa){const l=el('label','co-widget-account'),n=el('input');n.type='color';n.value=cfg.accountColors[a.key]??a.color;n.setAttribute('aria-label',a.label+' '+t('színe','color'));n.oninput=()=>change({accountColors:{...cfg.accountColors,[a.key]:n.value}});l.append(el('span','',a.label),n);colorBox.append(l)}
  box.append(colorBox);paint();section.append(box);
 }
 main.append(section);
}
function settings(main,aa){
 main.append(el('h2','',t('Személyre szabás','Personalization')),el('p','co-caption',t('A beállítások csak erre a mintafelületre vonatkoznak.','Settings apply only to this sample preview.')));
 const live=el('a','co-tool',t('Éles fiókok · külön pilot','Live accounts · separate pilot'));live.href='./live.html';main.append(live);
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
   n.oninput=()=>{prefs[key][i]=key==='colors'?n.value:n.checked;if(key==='notifications')prefs.notificationDetails[i]=notificationPreference({...prefs.notificationDetails[i],enabled:n.checked});save()};row.append(l,n);box.append(row)
  }
  const detail=prefs.notificationDetails[i];
  const update=patch=>{prefs.notificationDetails[i]=notificationPreference({...prefs.notificationDetails[i],...patch});save()};
  const extra=el('details','co-panel');extra.append(el('summary','',t('Egyéni értesítések','Individual notifications')));
  extra.append(el('p','co-caption',t('Előnézeti beállítások, még nincs értesítésküldés.','Preview preferences; no notification delivery yet.')));
  function prefField(label,n){const row=el('div','co-setting'),l=el('label','',label);l.htmlFor=n.id;row.append(l,n);extra.append(row)}
  const sound=el('select','co-select');sound.id='sound-'+i;
  for(const [v,hu,en] of [['system','Rendszerhang','System sound'],['silent','Néma','Silent']]){const opt=el('option','',t(hu,en));opt.value=v;sound.append(opt)}
  sound.value=detail.sound;sound.onchange=()=>update({sound:sound.value});prefField(t('Értesítési hang','Sound'),sound);
  for(const [k,hu,en] of [['vibration','Rezgés','Vibration'],['quiet','Csendes időszak','Quiet hours'],['showContent','Tartalom megjelenítése','Show content']]){
   const n=el('input');n.id=k+'-'+i;n.type='checkbox';n.checked=detail[k];n.onchange=()=>update({[k]:n.checked});prefField(t(hu,en),n)
  }
  for(const [k,hu,en] of [['start','Csendes idő kezdete','Quiet start'],['end','Csendes idő vége','Quiet end']]){
   const n=el('input');n.id=k+'-'+i;n.type='time';n.value=detail[k];n.onchange=()=>update({[k]:n.value});prefField(t(hu,en),n)
  }
  box.append(extra);main.append(box)
 });
 widgetStudio(main,aa);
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
