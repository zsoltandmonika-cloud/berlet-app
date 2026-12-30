import test from 'node:test';
import assert from 'node:assert/strict';
import {usageGaugeState,createUsageGauge} from './codex-plan-gauge.mjs';
import {createUsageCache} from './codex-plan-usage-cache.mjs';
const now=1800000000000;
const fixture=(t=now)=>({source:'codex-app-server',status:'observed',plan:'plus',observedAt:t,windows:{fiveHour:{kind:'fiveHour',windowDurationMins:300,usedPercent:4,remainingPercent:96,resetAtMs:t+300000},weekly:{kind:'weekly',windowDurationMins:10080,usedPercent:4,remainingPercent:96,resetAtMs:t+604800000}},credits:{hasCredits:false,unlimited:false,balance:'0'}});
test('both provider windows display remaining and credits separately',()=>{
 const s=usageGaugeState(fixture(),now);assert.equal(s.state,'observed');assert.equal(s.windows.fiveHour.remainingPercent,96);assert.equal(s.windows.weekly.remainingPercent,96);assert.equal(s.credits.balance,'0');
});
test('stale or future observation and expired reset never imply a refill',()=>{
 assert.equal(usageGaugeState(fixture(),now+60001).state,'stale');assert.equal(usageGaugeState(fixture(now+1),now).state,'unavailable');
 const f=fixture();f.windows.fiveHour.resetAtMs=now;assert.equal(usageGaugeState(f,now).windows.fiveHour.remainingPercent,null);
});
test('missing, corrupt, swapped or wrong provider data never fabricates percentage',()=>{
 for(const bad of [null,undefined,{...fixture(),source:'other'},{...fixture(),plan:'free'}])assert.equal(usageGaugeState(bad,now).state,'unavailable');
 const f=fixture();f.windows.weekly=null;f.windows.fiveHour.remainingPercent=100;assert.equal(usageGaugeState(f,now).windows.fiveHour.status,'unknown');
 f.windows.fiveHour=fixture().windows.weekly;assert.equal(usageGaugeState(f,now).state,'unavailable');
});
test('thresholds are inclusive at 25 and 10; genuine zero displayed',()=>{
 for(const [r,status] of [[26,'healthy'],[25,'warning'],[11,'warning'],[10,'critical'],[0,'critical']]){
  const f=fixture();Object.assign(f.windows.fiveHour,{remainingPercent:r,usedPercent:100-r});assert.equal(usageGaugeState(f,now).windows.fiveHour.status,status);
 }
});
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.textContent=''}
 append(...xs){this.children.push(...xs)}prepend(...xs){this.children.unshift(...xs)}setAttribute(k,v){this.attributes[k]=v}removeAttribute(k){delete this.attributes[k];delete this[k]}
}
const document={createElement:t=>new Element(t)};
const flatten=e=>[e,...e.children.flatMap(flatten)];
test('gauge renderer HU/EN, native progress semantics, details, stale removal',()=>{
 const g=createUsageGauge(document);g.update(fixture(),{now});
 const rows=flatten(g.root),numbers=rows.filter(x=>x.className==='mc-usage-number'),bars=rows.filter(x=>x.tagName==='progress');
 assert.deepEqual(numbers.map(x=>x.textContent),['96%','96%']);assert.deepEqual(bars.map(x=>x.value),[96,96]);
 assert.ok(rows.some(x=>x.textContent.includes('Vásárolt kreditek: 0')));assert.ok(rows.some(x=>x.tagName==='details'));
 g.update(fixture(),{now,lang:'en'});assert.ok(rows.some(x=>x.textContent==='5-hour · remaining'));assert.ok(rows.some(x=>x.textContent.includes('Purchased credits: 0')));
 g.update(fixture(),{now:now+60001,lang:'en'});assert.deepEqual(numbers.map(x=>x.textContent),['—','—']);assert.ok(bars.every(x=>x.hidden&&x.value===undefined));
});
const tick=()=>new Promise(r=>setImmediate(r));
test('cache disabled without enrolled account; simultaneous requests coalesce; strips unknown fields',async()=>{
 let t=now,calls=0,resolve;
 const read=()=>{calls++;return new Promise(r=>resolve=r)};
 const disabled=createUsageCache({read,now:()=>t});assert.equal(disabled.get().status,'unavailable');await tick();assert.equal(calls,0);
 const cache=createUsageCache({expectedEmail:'fixture@example.invalid',read,now:()=>t});
 for(let i=0;i<20;i++)assert.equal(cache.get().status,'unavailable');await tick();assert.equal(calls,1);
 resolve({...fixture(),email:'must-not-expose@example.invalid',secret:'must-not-expose'});await tick();
 const data=cache.get();assert.equal(data.windows.fiveHour.remainingPercent,96);assert.ok(!JSON.stringify(data).includes('must-not-expose'));
 data.windows.fiveHour.remainingPercent=0;assert.equal(cache.get().windows.fiveHour.remainingPercent,96);
 t+=30001;cache.get();cache.get();await tick();assert.equal(calls,2);
 resolve(null);await tick();assert.equal(cache.get().status,'unavailable');
});
test('cache expires during a pending read and never serves stale percentages',async()=>{
 let t=now,resolve,calls=0;
 const cache=createUsageCache({expectedEmail:'fixture@example.invalid',now:()=>t,read:()=>++calls===1?Promise.resolve(fixture()):new Promise(r=>resolve=r)});
 cache.get();await tick();assert.equal(cache.get().status,'observed');t+=61000;
 assert.equal(cache.get().status,'unavailable');await tick();assert.equal(calls,2);resolve(null);await tick();assert.equal(cache.get().status,'unavailable');
});
