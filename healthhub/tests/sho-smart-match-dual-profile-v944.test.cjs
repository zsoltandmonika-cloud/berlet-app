'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const app=read('healthhub/guardian/smart-260-connect/app.mjs');
const registry=read('healthhub/guardian/smart-match-studio/studio-route-registry-v1.mjs');
const guardian=read('healthhub/guardian/guardian-smart-match-pin-v1.mjs');
const html=read('healthhub/guardian/smart-260-connect/index.html');
const css=read('healthhub/guardian/smart-260-connect/style.css');
const guardianHtml=read('healthhub/guardian/index.html');

function config(stored,search=''){
 const start=app.indexOf('const storedProfile=');
 const end=app.indexOf('let selectedFeeders=');
 assert.ok(start>0&&end>start,'profile configuration must be standalone');
 const block=app.slice(start,end);
 const storage={getItem:k=>k==='hh-profile'?stored:null};
 return vm.runInNewContext(block+';({PROFILE,STORAGE,ACTIVE_PIN_KEY,DELETED_SAMPLES_KEY})',
  {localStorage:storage,location:{search},URLSearchParams});
}

test('Existing Mónika templates, active pin and deletion list keep exact original storage keys',()=>{
 const m=config('m');
 assert.equal(m.PROFILE,'monika');
 assert.equal(m.STORAGE,'sh9-smart-match-templates-v1-m');
 assert.equal(m.ACTIVE_PIN_KEY,'sh9-smart-match-active-pin-v1-m');
 assert.equal(m.DELETED_SAMPLES_KEY,'sh9-smart-match-deleted-samples-v940');
 assert.equal(config(null).PROFILE,'monika','legacy no-profile pages remain backward compatible');
});

test('Zsolt has independent route, pin and deleted-sample keys; direct Guardian link keeps identity',()=>{
 const z=config('z');
 assert.equal(z.PROFILE,'zsolt');
 assert.equal(z.STORAGE,'sh9-smart-match-templates-v1-z');
 assert.equal(z.ACTIVE_PIN_KEY,'sh9-smart-match-active-pin-v1-z');
 assert.equal(z.DELETED_SAMPLES_KEY,'sh9-smart-match-deleted-samples-v940-z');
 assert.equal(config('m','?profile=z&pinned=1&id=zsolt-home-to-david-anna').PROFILE,'zsolt');
 assert.equal(config('z','?profile=m&pinned=1&id=monika-260').PROFILE,'monika');
});

test('Zsolt gets his own reversible Otthon to Dávidék drafts with no invented three-leg times',async()=>{
 const {HOME,FAMILY_OUTBOUND,FAMILY_RETURN}=await import('../guardian/smart-260-connect/core.mjs');
 const {familyIITemplates}=await import('../guardian/smart-match-family-single-vehicle-v1.mjs');
 const {ZS_SAMPLES:out,profileSamples}=await import('../guardian/smart-match-studio/studio-route-registry-v1.mjs');
 assert.match(app,/import \{ZS_SAMPLES\} from "\.\.\/smart-match-studio\/studio-route-registry-v1\.mjs"/);
 assert.equal(out.length,5);
 const all=profileSamples('zsolt');
 assert.equal(all.length,7);
 assert.ok(all.every(x=>x.profile==='zsolt'));
 assert.equal(all.find(x=>x.id==='zsolt-home-to-david-anna-ii').reverseId,'zsolt-david-anna-to-home-ii');
 assert.ok(out.every(x=>x.profile==='zsolt'));
 const outbound=out.find(x=>x.id==='zsolt-home-to-david-anna');
 const back=out.find(x=>x.id==='zsolt-david-anna-to-home');
 assert.equal(outbound.reverseId,back.id);
 assert.equal(back.reverseId,outbound.id);
 assert.equal(outbound.originLabel,'Otthon');
 assert.equal(back.destinationLabel,'Otthon');
 assert.equal(outbound.multiLegDraft,true);
 assert.equal(back.multiLegDraft,true);
 const toMorgan=out.find(x=>x.id==='zsolt-home-to-morgan-stanley');
 const fromMorgan=out.find(x=>x.id==='zsolt-morgan-stanley-to-home');
 assert.ok(toMorgan&&fromMorgan,'Zsolt must have a real Morgan Stanley roundtrip pair');
 assert.equal(toMorgan.reverseId,fromMorgan.id);
 assert.equal(fromMorgan.reverseId,toMorgan.id);
 assert.equal(toMorgan.destinationLabel,'Morgan Stanley · Millennium III');
 assert.equal(fromMorgan.originLabel,'Morgan Stanley · Millennium III');
 assert.equal(toMorgan.destinationTransitStop,'Közvágóhíd H');
 assert.equal(toMorgan.targetStop,'Közvágóhíd H');
 assert.equal(toMorgan.targetRoute,'tram:1');
 assert.deepEqual(Array.from(toMorgan.targetRoutes),['tram:1']);
 assert.equal(toMorgan.arrivalTargetDate,'2026-11-13');
 assert.equal(toMorgan.arrivalTargetTime,'13:40');
 assert.equal(toMorgan.recommendedBusDeparture,'12:22');
 assert.equal(toMorgan.recommendedBusStatus,'published_timetable_recheck');
 assert.equal(fromMorgan.targetAfterStop,'Citronella utca');
 assert.deepEqual(Array.from(fromMorgan.feederRoutes),['tram:1']);
 assert.equal(fromMorgan.originStop,'Közvágóhíd H');
 assert.deepEqual(Array.from(toMorgan.flowSteps).map(x=>x.label),['Otthon','≈ 10p','260','1','≈ 4–6p','Morgan Stanley']);
 assert.deepEqual(Array.from(fromMorgan.flowSteps).map(x=>x.label),['Morgan Stanley','≈ 4–6p','1','260','≈ 10p','Otthon']);
 for(const item of [toMorgan,fromMorgan]){
  assert.equal(item.profile,'zsolt');
  assert.equal(item.favoriteRoute,false,'Never mistake Morgan Stanley for family favorite slot 7');
  assert.equal(item.destinationFavoriteSlot,null);
  assert.equal(item.originFavoriteSlot,null);
  assert.equal(item.multiLegDraft,false,'Two lines, never mislabel as 3-line calculation');
  assert.equal(item.type,'transfer');
  assert.ok(item.flowSteps.every(s=>typeof s.detail==='string'&&s.detail.length<=120));
 }
 assert.equal(FAMILY_OUTBOUND.profile,'monika');
 assert.equal(FAMILY_RETURN.profile,'monika');
 assert.match(app,/const multiLeg=item\.multiLegDraft===true/);
 assert.match(app,/nincs hitelesített indulási idő/);
});

test('Saved template operations and reminder name follow selected profile, with no cross-profile copying',()=>{
 assert.match(app,/x\.profile===PROFILE/);
 assert.match(app,/const PROFILE_SAMPLES=Object\.freeze\(\[\.\.\.\(PROFILE==="monika"\?SAMPLES:ZS_SAMPLES\),\.\.\.familyIITemplates\(PROFILE\)\]\)/);
 assert.match(app,/profile:PROFILE/);
 assert.match(app,/localStorage\.setItem\(STORAGE,JSON\.stringify\(state\.items\.filter\(x=>!isStudioId\(x\.id\)\)\)\)/);
 assert.match(app,/localStorage\.setItem\(ACTIVE_PIN_KEY,item\.id\)/);
 assert.match(app,/DELETED_SAMPLES_KEY=PROFILE==="monika"\?/);
 assert.match(app,/window\.addEventListener\("storage",e=>\{/);
 assert.match(app,/const msg=\(PROFILE==="monika"\?"Mónika":"Zsolt"\)/);
});

test('Family Guard uses profile-specific pinned route and does not fake a departure for Zsolt family draft',()=>{
 assert.match(guardian,/Z_STORAGE="sh9-smart-match-templates-v1-z"/);
 assert.match(guardian,/Z_ACTIVE="sh9-smart-match-active-pin-v1-z"/);
 assert.match(guardian,/x\.profile==="zsolt"/);
 assert.match(guardian,/FULL\+"\?profile=z&pinned=1&id="/);
 assert.match(guardian,/FULL\+"\?pinned=1&id="\+encodeURIComponent\(target\)\+"&profile=m"/);
 assert.match(guardian,/if\(state\.item\.multiLegDraft===true&&!monikaFamily\)/);
 assert.match(guardian,/3 járatos útvonal · menetrendi párosítás még nincs/);
 assert.match(guardian,/b\.hidden=activeProfile\(\)!=="monika"/);
 assert.match(guardianHtml,/guardian-smart-match-pin-v1\.mjs\?v=20261207-ql-race-guard&smartLocation=4-family-pair&manualSync=2-foreground/);
});

test('Interview day uses actual 260 and tram 1, 13:40 goal is NOT claimed as computed ETA',()=>{
 const BKK=require('../guardian/bkk-catalog-v801.json');
 assert.ok(BKK.routes.some(x=>x.id==='1'&&x.mode==='tram'));
 assert.match(registry,/targetRoute:"tram:1",targetRoutes:\["tram:1"\]/);
 assert.match(registry,/arrivalTargetDate:"2026-11-13",arrivalTargetTime:"13:40"/);
 assert.match(registry,/recommendedBusDeparture:"12:22"/);
 assert.match(registry,/recommendedBusStatus:"published_timetable_recheck"/);
 assert.match(app,/A mai indulások nem élőben ellenőrzöttek/);
 assert.match(registry,/érkezési cél 13:40/);
 assert.match(app,/érkezési cél "\+item\.arrivalTargetTime/);
 assert.match(app,/Cél: "\+item\.arrivalTargetTime/);
 assert.match(app,/if\(multiLeg\|\|!coverage\(/);
});
test('Saved Morgan starter templates migrate only when old 4-6 route is untouched',()=>{
 assert.match(app,/item\.routeSource\?\.includes\("BKK 4-6 tram reroute"\)/);
 assert.match(app,/const oldFeeder=going\?\["260","17","19"\]:\["tram:4-6","17","19"\]/);
 assert.match(app,/JSON\.stringify\(item\.feederRoutes\)===JSON\.stringify\(oldFeeder\)/);
 assert.match(app,/if\(!untouched\)continue/);
 assert.match(app,/const pinned=item\.pinned===true,title=item\.title/);
});

test('Morgan Stanley presets are never labeled as the unrelated Dávidék family route',()=>{
 assert.doesNotMatch(app,/Smart Match · Otthon ⇄ Dávidék · megállók ellenőrizve/);
 assert.match(app,/Smart Match · "\+shortTitle\(item\)\+" · járatsorrend mentve/);
 assert.match(registry,/const MORGAN_OUTBOUND=Object\.freeze/);
 assert.match(registry,/const MORGAN_RETURN=Object\.freeze/);
 assert.match(registry,/Lechner Ödön fasor 8/);
});

test('Explicit Zsolt interview link pins and persists the Morgan route without touching Monika',()=>{
 assert.match(app,/function pinInterviewLink\(\)/);
 assert.match(app,/if\(PROFILE!=="zsolt"\|\|item\?\.id!=="zsolt-home-to-morgan-stanley"\)return false/);
 assert.match(app,/item\.pinned=true/);
 assert.match(app,/if\(!persist\(\)\)/);
 assert.match(app,/localStorage\.setItem\(ACTIVE_PIN_KEY,item\.id\)/);
 assert.match(app,/history\.replaceState\(null,"",pinnedRouteUrl\(true\)\)/);
 assert.match(app,/params\.get\("pin"\)==="1"/);
 assert.match(app,/params\.get\("profile"\)==="z"/);
 assert.match(app,/params\.get\("id"\)==="zsolt-home-to-morgan-stanley"/);
 assert.match(app,/url\.searchParams\.set\("profile",PROFILE==="zsolt"\?"z":"m"\)/);
 assert.match(app,/url\.searchParams\.delete\("pin"\)/);
});

test('Interview timeline shows 12:05 planning departure and 12:22 bus without faking tram 1 arrival',()=>{
 assert.match(app,/function showMorganInterview\(item,date\)/);
 assert.match(app,/date===item\.arrivalTargetDate\)\{showMorganInterview\(item,date\);return\}/);
 assert.match(app,/leaveMs:wallEpoch\(date,12\*60\+5\),busMs:wallEpoch\(date,12\*60\+22\)/);
 assert.match(app,/\["OTTHONRÓL INDULÁS · TERV","12:05"/);
 assert.match(app,/\["260 · CITRONELLA UTCA","12:22"/);
 assert.match(app,/\["1-ES VILLAMOS","Csatlakozás ellenőrzendő"/);
 assert.match(app,/\["MORGAN STANLEY","🎯 13:40"/);
 assert.match(app,/void loadFeed\(\)\.then\(\(\)=>/);
 assert.match(app,/full260Timetable\(state\.data,date,"work"\)/);
 assert.match(app,/p\.verified=published\.some\(row=>row\.departMs===p\.busMs&&row\.scheduled===true\)/);
 assert.match(app,/state\.morganPlan\)\{updateMorganClock\(now\);return\}/);
 assert.match(app,/morgan stanley\/i\.test\(item\.destinationLabel/);
});
test('Interview countdown is from suggested home departure, not unverified tram ETA',()=>{
 const begin=app.indexOf('function updateMorganClock(now=Date.now()){');
 const end=app.indexOf('function stampMorganFlow(p){',begin);
 assert.ok(begin>0&&end>begin);
 const nodes=new Map();
 const $=id=>{if(!nodes.has(id))nodes.set(id,{style:{setProperty(){}}});return nodes.get(id)};
 const home=Date.parse('2026-11-13T11:05:00Z');
 const state={morganPlan:{leaveMs:home}};
 const source=app.slice(begin,end)+'; updateMorganClock;';
 const fn=vm.runInNewContext(source,{state,$,current:()=>({id:'zsolt-home-to-morgan-stanley'}),Date,Math});
 fn(Date.parse('2026-11-13T08:09:00Z'));
 assert.equal(nodes.get('countdown').textContent,'02:56:00');
 assert.equal(nodes.get('countdownLabel').textContent,'indulásig');
 fn(Date.parse('2026-11-13T11:06:00Z'));
 assert.equal(nodes.get('countdown').textContent,'00:00');
 assert.equal(nodes.get('countdownLabel').textContent,'terv lejárt');
});

test('Zsolt is blue, Mónika styling remains untouched, and app is cache-busted',()=>{
 assert.match(html,/id="smProfileBadgeV944"/);
 assert.match(html,/app\.mjs\?v=20261128-family-safe&manualDirection=1/);
 assert.match(html,/style\.css\?v=950-zsolt-interview-timeline/);
 assert.match(css,/body\[data-smart-match-profile="z"\]\{--pink:#79bfff/);
 assert.doesNotMatch(css,/body\[data-smart-match-profile="m"\]/);
 assert.match(app,/document\.body\.dataset\.smartMatchProfile=PROFILE==="monika"\?"m":"z"/);
});

test('Legacy persistence excludes Studio schemas while retaining existing profile templates',()=>{
 const start=app.indexOf('function persist(){'),end=app.indexOf('function publishActivePin(',start);
 assert.ok(start>=0&&end>start);
 for(const profile of ['m','z']){
  const legacy={id:profile==='m'?'monika-260':'zsolt-home-to-david-anna',profile:profile==='m'?'monika':'zsolt'};
  const studio={id:'studio-qa-out',profile:legacy.profile};
  const writes=[];
  const persist=vm.runInNewContext(app.slice(start,end)+';persist',{state:{items:[legacy,studio]},STORAGE:'sh9-smart-match-templates-v1-'+profile,isStudioId:id=>id.startsWith('studio-'),localStorage:{setItem:(k,v)=>writes.push([k,v])},toast:()=>assert.fail('unexpected persistence failure')});
  assert.equal(persist(),true);
  assert.deepEqual(writes,[['sh9-smart-match-templates-v1-'+profile,JSON.stringify([legacy])]]);
 }
});
