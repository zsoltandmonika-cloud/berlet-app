const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('sh9/index.html');
const script=read('sh9/outlook-agenda-v1.js');
const css=read('sh9/outlook-agenda-v1.css');
const model=require('../../sh9/outlook-agenda-model-v1.js');
function ev(id,start,end,showAs='busy',opts={}){
 return {id,subject:id,start:{dateTime:start,timeZone:'UTC'},end:{dateTime:end,timeZone:'UTC'},showAs,...opts};
}
const a=ev('A','2026-10-26T08:00:00','2026-10-26T09:00:00');
const b=ev('B','2026-10-26T08:30:00','2026-10-26T09:30:00');
test('SH9 Outlook Agenda flags true overlapping busy intervals',()=>{
 const result=model.analyze([a,b]);
 assert.equal(result.events.length,2);
 assert.deepEqual([...result.conflicts].sort(),['A','B']);
 assert.equal(model.headline(result,new Date('2026-10-26T07:00:00Z')).status,'conflict');
 assert.match(model.headline(result,new Date('2026-10-26T07:00:00Z')).value,/^⚠ /);
 assert.match(model.headline(result,new Date('2026-10-26T07:00:00Z')).value,/09:00/);
 assert.equal(model.headline(result,new Date('2026-10-26T07:00:00Z')).detail,'A');
});
test('Calendar preview shows actual Budapest date and time above the subject',()=>{
 const future=ev('Próbaesemény','2026-11-03T15:00:00','2026-11-03T16:00:00');
 const h=model.headline(model.analyze([future]),new Date('2026-10-31T12:00:00Z'));
 assert.equal(h.status,'ready');
 assert.match(h.value,/2026/);
 assert.match(h.value,/11\.03/);
 assert.match(h.value,/3/);
 assert.match(h.value,/16:00/);
 assert.doesNotMatch(h.value,/Következő|^Ma /);
 assert.equal(h.detail,'Próbaesemény');
 const today=model.headline(model.analyze([future]),new Date('2026-11-03T09:00:00Z'));
 assert.match(today.value,/2026\.11\.03\./);
 const crossYear=ev('Évkezdés','2027-01-01T09:00:00','2027-01-01T10:00:00');
 assert.match(model.headline(model.analyze([crossYear]),new Date('2026-12-31T19:00:00Z')).value,/2027/);
});
test('Adjacency, free times, canceled events and duplicates cannot create phantom collisions',()=>{
 const touch=ev('C','2026-10-26T09:00:00','2026-10-26T10:00:00');
 const free=ev('Free','2026-10-26T08:15:00','2026-10-26T08:45:00','free');
 const cancel=ev('Canceled','2026-10-26T08:15:00','2026-10-26T08:45:00','busy',{isCancelled:true});
 const result=model.analyze([a,touch,free,cancel,a]);
 assert.equal(result.events.length,3);
 assert.equal(result.conflicts.size,0);
});
test('Private Outlook subjects stay hidden and malformed/unsupported timezone dates are rejected',()=>{
 const privateEvent=ev('Sensitive','2026-10-26T10:00:00','2026-10-26T11:00:00','busy',{sensitivity:'private',subject:'NEVER SHOW THIS'});
 const privateModel=model.normalize(privateEvent);
 assert.equal(privateModel.title,'Privát esemény');
 assert.equal(model.normalize(ev('Invalid','2026-10-26T11:00:00','2026-10-26T10:00:00')),null);
 assert.equal(model.normalize(ev('InvalidTimezone','2026-10-26T11:00:00','2026-10-26T12:00:00','busy',{start:{dateTime:'2026-10-26T11:00:00',timeZone:'Europe/Budapest'}})),null);
 assert.equal(model.normalize({...privateEvent,id:null}),null);
});
test('All-day busy conflicts count; tentative and out-of-office count; free birthdays do not',()=>{
 const busyAllDay=ev('AllDay','2026-10-26T00:00:00','2026-10-27T00:00:00','busy',{isAllDay:true});
 const maybe=ev('Tentative','2026-10-26T10:00:00','2026-10-26T10:30:00','tentative');
 const away=ev('Away','2026-10-26T11:00:00','2026-10-26T13:00:00','oof');
 const birthday=ev('Birthday','2026-10-26T00:00:00','2026-10-27T00:00:00','free',{isAllDay:true});
 const result=model.analyze([busyAllDay,maybe,away,birthday]);
 assert.deepEqual([...result.conflicts].sort(),['AllDay','Away','Tentative']);
 assert.equal(model.headline(model.analyze([]),new Date('2026-10-26')).status,'ready');
});
test('SHO launchpad keeps twelve module tiles and five standard taskbar controls',()=>{
 assert.equal([...html.matchAll(/<(?:button|a) class="tile" data-module="/g)].length,12);
 const dock=html.match(/<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.equal((dock.match(/<button\b/g)||[]).length,5);
 for(const id of ['home','ask','back','alerts','admin'])assert.ok(dock.includes('id="'+id+'"'));
 for(const name of ['Egészség','Biztonság','Utazás','Bevásárlás'])assert.ok(html.includes('data-module="'+name+'"'));
 assert.match(html,/data-nav="Ask Léna"/);
 assert.doesNotMatch(html,/data-nav="Idővonal"/);
 assert.match(html,/<a class="tile" data-module="Utazás" href="\/berlet-app\/sh9\/smart-travel\/"/);
});
test('SH9 Start Page uses real agenda dialog and read-only gated Outlook, not fake synced events',()=>{
 for(const id of ['sh9CalendarCell','sh9CalendarSummary','sh9CalendarValue','sh9CalendarSub','sh9AgendaDialog','sh9AgendaList','sh9AgendaStatus','sh9AgendaConnect','sh9AgendaSave','sh9AgendaAccount','sh9AgendaClientId']){
  assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.match(html,/outlook-agenda-v1\.css/);
 assert.match(html,/outlook-agenda-v1\.js/);
 assert.match(html,/outlook-agenda-model-v1\.js/);
 assert.match(html,/Nincs összekötve/);
 assert.match(css,/\.sh9-agenda-event\.is-conflict/);
 assert.match(script,/Calendars\.Read/);
 assert.match(script,/code_challenge_method','S256'/);
 assert.match(script,/login\.microsoftonline\.com\/consumers/);
 assert.match(script,/graph\.microsoft\.com\/v1\.0/);
 assert.doesNotMatch(script,/client_secret|password=|SH9_MOCK_EVENTS/);
 assert.doesNotMatch(script,/zsolt\.monika@outlook\.com/i,'Do not publish personal account as constant on public GitHub');
});

test('Golden pink/purple highlights only live Outlook values and agenda entries',()=>{
 assert.match(html,/href="\.\/outlook-agenda-v1\.css\?v=8-date-time-first"/);
 assert.match(css,/#sh9CalendarCell\[data-status="ready"\] \.sh9-calendar-summary \.sh9-info-value\{color:#d8bafa\}/);
 assert.match(css,/#sh9CalendarCell\[data-status="ready"\] \.sh9-calendar-summary \.sh9-info-sub\{color:#f4b7ea\}/);
 assert.match(css,/\.sh9-agenda-subject\{[^}]*color:#f4b7ea/);
 assert.match(css,/\.sh9-agenda-hour\{[^}]*color:#d8bafa/);
 assert.match(css,/#sh9CalendarCell\[data-status="conflict"\] \.sh9-info-value\{color:#ffd6ad\}/);
 assert.match(css,/#sh9CalendarCell\[data-status="error"\] \.sh9-info-value\{color:#ffd9d9\}/);
 assert.doesNotMatch(css,/#sh9CalendarCell\[data-status="pending"\][^\n]*color:#f4b7ea/);
});

test('All three SH9 live info cells have full-size accessible click targets and safe destinations',()=>{
 const strip=html.match(/<section class="info"[^>]*>([\s\S]*?)<\/section>/)[1];
 const wiring=read('sh9/sho-preview/sho-wiring-v2.js');
 assert.match(strip,/<button type="button" data-demo="date">/);
 assert.match(strip,/id="dateHeading">DÁTUM/);
 assert.match(strip,/id="nameDay"/);
 assert.match(strip,/<button type="button" data-demo="weather">/);
 assert.match(strip,/id="wxValue"/);
 assert.match(strip,/<a class="sh9-calendar-click-target" id="sh9CalendarCell" href="https:\/\/outlook\.live\.com\/calendar\/0\/view\/month"/);
 assert.ok(wiring.includes("if(kind==='date')w.open('https://outlook.live.com/calendar/0/view/month','_blank','noopener,noreferrer');"));
 assert.ok(wiring.includes("if(kind==='weather')w.location.assign(METNET_FORECAST_URL);"));
 assert.ok(wiring.includes("const METNET_FORECAST_URL='https://www.metnet.hu/szamitogepes-elorejelzes/Budapest%20III.';"));
 assert.match(html,/\.info>button\{[^}]*height:100%/);
 assert.match(html,/button:focus-visible\{outline:/);
 assert.doesNotMatch(script,/card\.addEventListener\('click',show\)/);
 assert.match(script,/card\.setAttribute\('aria-label'/);
 assert.doesNotMatch(script,/summary\.addEventListener\('click',show\)/);
 assert.match(css,/#sh9CalendarCell\.sh9-calendar-click-target:focus-visible/);
 assert.match(html,/src="\.\/outlook-agenda-v1\.js\?v=20261113-outlook-month-repeatable-self-v2"/);
});
test('Daily nameday, weather reading, calendar entry are pink; alerts retain their own contrast',()=>{
 assert.match(css,/#sh9NamedayCell \.sh9-info-value,/);
 assert.match(css,/#sh9NamedayCell \.sh9-nameday-value,/);
 assert.match(css,/#sh9NamedayCell \.sh9-nameday-label\{color:#bde4ff\}/);
 assert.match(css,/#sh9WeatherCell6 \.sh9-info-value,/);
 assert.match(css,/#sh9WeatherCell6 \.sh9-info-sub,/);
 assert.match(css,/#sh9CalendarCell\[data-status="ready"\] \.sh9-calendar-summary \.sh9-info-value\{color:#d8bafa\}/);
 assert.match(css,/#sh9CalendarCell\[data-status="ready"\] \.sh9-calendar-summary \.sh9-info-sub\{color:#f4b7ea\}/);
 assert.match(css,/#sh9CalendarCell\[data-status="conflict"\] \.sh9-info-value\{color:#ffd6ad\}/);
 assert.match(css,/#sh9CalendarCell\[data-status="error"\] \.sh9-info-value\{color:#ffd9d9\}/);
});

test('native SH9 browser handoff opens private calendar through trusted native host, not false native sync',()=>{
 assert.match(html,/outlook-agenda-v1\.js\?v=20261113-outlook-month-repeatable-self-v2/);
 assert.match(script,/if\(NATIVE\)sub\.textContent='Outlook Naptár ›'/);
 assert.doesNotMatch(script,/card\.addEventListener\('click',e=>\{\s*e\.preventDefault\(\)/);
 assert.match(script,/const OUTLOOK_CALENDAR='https:\/\/outlook\.live\.com\/calendar\/0\/view\/month'/);
 assert.match(script,/if\(new URLSearchParams\(w\.location\.search\)\.get\('sh9calendar'\)==='1'\)show\(\)/);
 assert.match(script,/setCard\('Outlook Agenda','Megnyitás a böngészőben ›','pending'\)/);
 assert.doesNotMatch(script,/client_secret/);
});
