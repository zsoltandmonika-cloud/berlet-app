import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectBudySettings,activeBudyAccounts,selectionForBudy,createBudySettingsPanel} from '../connect-one/budy-mail-settings-v1.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333',d='44444444-4444-4444-8444-444444444444';
const rows=[{profile:'z',provider:'gmail',status:'active',connectionId:a},{profile:'z',provider:'outlook',status:'active',connectionId:b},{profile:'m',provider:'gmail',status:'active',connectionId:c},{profile:'z',provider:'m365',status:'reauthentication_required',connectionId:d}];
const make=(accountIds,enabled=true)=>({accountIds,enabled,sound:true});
test('only active accounts of the authenticated profile are selectable',()=>{
 assert.deepEqual(activeBudyAccounts(rows,'z').map(x=>x.connectionId),[a,b]);assert.deepEqual(activeBudyAccounts(rows,'m').map(x=>x.connectionId),[c]);
 assert.deepEqual(selectionForBudy(make([a,c,d]),rows,'z'),make([a]));
});
test('none, one, multiple and master off are independent',()=>{
 for(const ids of [[],[a],[a,b]])assert.deepEqual(selectionForBudy(make(ids),rows,'z'),make(ids));
 assert.deepEqual(selectionForBudy(make([a,b],false),rows,'z'),make([a,b],false));
});
test('newly connected accounts are never automatically selected',()=>{
 assert.deepEqual(selectionForBudy(make([a]),rows,'z').accountIds,[a]);
 assert.deepEqual(selectionForBudy(make([a]),rows.filter(x=>x.connectionId!==a),'z').accountIds,[]);
});
test('invalid input, duplicate IDs and extra keys rejected',()=>{
 for(const x of [make([a,a]),make(['invalid']),{...make([a]),profile:'m'},{...make([a]),enabled:1}])assert.throws(()=>projectBudySettings(x),/invalid_notification_binding/);
});

test('native test mode cannot save preferences or activate exclusive route',async()=>{
 class El{
  constructor(tag){this.tagName=tag;this.children=[];this.hidden=false;this.textContent='';}
  append(...els){this.children.push(...els)}
  prepend(el){this.children.unshift(el)}
  insertBefore(el,ref){this.children.splice(this.children.indexOf(ref),0,el)}
  setAttribute(){}
 }
 const doc={createElement:t=>new El(t),defaultView:{confirm:()=>true}};
 const actions=[];let saves=0;
 const root=createBudySettingsPanel({doc,profile:'z',rows,accountName:c=>c.provider,initial:make([a],false),back(){},isActive:()=>true,testOnly:true,save:async()=>{saves++},nativePair:async kind=>{actions.push(kind);return {testSent:true}}});
 const all=el=>[el,...el.children.flatMap(all)],els=all(root);
 const activate=els.find(e=>e.textContent==='Aktiválás a teszt után'),send=els.find(e=>e.textContent==='Tesztértesítés');
 assert.equal(activate.hidden,true);assert.equal(send.hidden,false);
 await activate.onclick();await root.onsubmit({preventDefault(){}});await send.onclick();
 assert.deepEqual(actions,['test']);assert.equal(saves,0);
 const src=readFileSync(new URL('../connect-one/live-page.mjs',import.meta.url),'utf8');
 assert.match(src,/const BUDY_NATIVE_PAIRING_PILOT=true;/);
 assert.match(src,/const BUDY_EVENT_RESOLVER_ENABLED=false;/);
 assert.match(src,/testOnly:true/);
 assert.match(src,/\['issue','test','revoke'\]\.includes\(action\)/);
});
