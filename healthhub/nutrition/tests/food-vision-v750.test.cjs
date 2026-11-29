'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('index.html'),vision=read('hh-food-vision-v750.js');
const diary=read('nutrition-preview-v592.js'),gateway=read('hh-bevitel-premium-v643.js');
const style=read('hh-food-vision-v750.css');
assert.match(html,/hh-food-vision-v750\.js\?v=752-golden-review&amp;rev=20261129-one-tap/);
assert.match(html,/hh-food-vision-v750\.css\?v=752-golden-stepper/);
assert.match(html,/Fotó · Felismerés · Napló/);
assert.doesNotMatch(html,/AI Bevitel, fotós felismerés: hamarosan/);
assert.doesNotMatch(gateway,/ai\?\.addEventListener\('click'/); // tile is owned by the AI module
assert.match(diary,/recordAiMeal:payload/);
assert.match(diary,/payload\?\.expectedProfile!==active/);
assert.match(diary,/if\(row\.aiVision&&window\.HH_FOOD_VISION_V750/);
assert.match(diary,/confirmedByUser:true/);
assert.match(diary,/source:'estimated'/);
assert.match(style,/hhVisionCommit750/);
assert.match(style,/hhVisionStep752/);
assert.match(style,/hhVisionMacroGrid752/);
assert.match(vision,/function stage\(next\)/);
assert.match(vision,/node\('details','hhVisionFood750'\)/);
assert.match(vision,/stage\('review'\)/);
assert.doesNotMatch(vision,/localStorage\.setItem|Dropbox-API-Arg|indexedDB\.open/);
assert.match(vision,/new File\(\[blob\]/); // fresh JPEG strips original EXIF metadata
assert.doesNotMatch(vision,/js\.puter\.com|puter\.ai|ai\.listModels/);
assert.match(vision,/provider\.vision\(requestPrompt,file,\{photoConsentFromScan:true\}\)/);
assert.match(html,/hh-cookbook-ai-cf-preview\.js/);
assert.ok(html.indexOf('hh-cookbook-ai-cf-preview.js')<html.indexOf('hh-food-vision-v750.js'));
new vm.Script(vision);
new vm.Script(diary);
new vm.Script(gateway);
const window={addEventListener:()=>{}};
const doc={readyState:'loading',addEventListener:()=>{}};
vm.runInNewContext(vision,{window,document:doc,Date,JSON,Array,Set,Math,Number,String,Intl});
const A=window.HH_FOOD_VISION_V750;
assert.equal(A.version,'750');
const out=A.parse({message:{content:'Here is JSON: {"name":"Csirkemell rizzsel","items":[{"name":"rizs","grams":150,"per100":{"kcal":130,"protein":2.7,"carbs":28,"fat":0.3},"uncertain":true},{"name":"csirkemell","grams":120,"per100":{"kcal":165,"protein":31,"carbs":0,"fat":3.6}}],"notes":"Az olaj nem látszik."}' }});
assert.equal(out.items.length,2);
assert.equal(out.items[0].uncertain,true);
const n=A.totals(out.items);
assert.equal(n.kcal,393);
assert.equal(n.protein,41.3);
assert.equal(n.carbs,42);
assert.equal(n.fat,4.8);
assert.throws(()=>A.parse('{"items":[]}'));
assert.throws(()=>A.parse('{"items":[{"name":"krumpli","grams":999999,"per100":{}}]}'));
const unknown=A.parse('{"name":"Saláta","items":[{"name":"öntet","grams":60,"per100":{"kcal":null,"protein":null,"carbs":null,"fat":null}}]}');
assert.equal(A.totals(unknown.items).kcal,null); // unknown is not 0 kcal
(async()=>{
 const file={type:'image/jpeg'},calls=[];
 await assert.rejects(A.recognizePhoto(file),/Cloudflare/);
 window.LENA_COOKBOOK_AI_V2={vision:async(prompt,input,options)=>{calls.push({prompt,input,options});return '{"name":"Rizs","items":[{"name":"rizs","grams":150,"per100":{"kcal":130,"protein":2.7,"carbs":28,"fat":0.3},"uncertain":true}]}'}};
 const recognized=await A.recognizePhoto(file);
 assert.equal(calls.length,1);assert.equal(calls[0].input,file);assert.equal(calls[0].options.photoConsentFromScan,true);assert.match(calls[0].prompt,/JSON/);
 assert.equal(recognized.model,'Cloudflare AI');assert.equal(A.totals(recognized.items).kcal,195);
 window.LENA_COOKBOOK_AI_V2.vision=async()=>{throw Error('offline')};
 await assert.rejects(A.recognizePhoto(file),/offline/);
 window.LENA_COOKBOOK_AI_V2.vision=async()=> '{"items":[]}';
 await assert.rejects(A.recognizePhoto(file),/tányér/);
 console.log('PASS Nutrition v750: authenticated Cloudflare adapter contract, strict JSON, transparent estimates, safe profile-specific confirmation, photo EXIF removal.');
})().catch(e=>{console.error(e);process.exitCode=1});


// Real modal-opening smoke test with a minimal DOM (no AI call and no user data).
{
 const registry=new Map(),events={};
 class Element {
  constructor(tag){this.tagName=tag;this.dataset={};this.children=[];this.handlers={};this.hidden=false;this.open=false;this.value='';}
  set id(v){this._id=v;registry.set(v,this)}
  get id(){return this._id}
  append(...nodes){this.children.push(...nodes)}
  appendChild(el){this.append(el);return el}
  addEventListener(name,fn){(this.handlers[name]??=[]).push(fn)}
  setAttribute(name,v){this[name]=v}
  removeAttribute(name){delete this[name]}
  replaceChildren(...next){this.children=next}
  click(){for(const fn of this.handlers.click||[])fn()}
  showModal(){this.open=true}
  close(){this.open=false}
 }
 const document={
  readyState:'complete',
  body:new Element('body'),head:new Element('head'),
  createElement:tag=>new Element(tag),
  getElementById:id=>registry.get(id)||null,
  addEventListener:(n,fn)=>{(events[n]??=[]).push(fn)},
  scripts:[]
 };
 const tile=new Element('button');tile.id='hhBevitelAI';document.body.append(tile);
 const win={addEventListener:()=>{},HH_NUTRITION_QUICK_API:{
  getProfile:()=> 'zsolt',recordAiMeal:()=>{}
 }};
 vm.runInNewContext(vision,{window:win,document,Date,JSON,Array,Set,Math,Number,String,Intl});
 assert.equal(tile.handlers.click.length,1,'AI click must have exactly one listener');
 tile.click();
 assert.equal(registry.get('hhVisionDialog750').open,true,'AI click must open the dialog');
 registry.get('hhVisionDialog750').close();
 win.HH_FOOD_VISION_V750.init();
 assert.equal(tile.handlers.click.length,1,'reinit must not register a duplicate listener');
 tile.click();
 assert.equal(registry.get('hhVisionDialog750').open,true,'second click must reopen dialog');

 const saved={id:'local-test-record',name:'Csirkemell rizzsel',meal:'Ebéd',aiVision:{
  model:'test-model',notes:'becsült',components:[
   {name:'csirkemell',grams:120,per100:{kcal:165,protein:31,carbs:0,fat:3.6},uncertain:false},
   {name:'rizs',grams:150,per100:{kcal:130,protein:2.7,carbs:28,fat:0.3},uncertain:true}
  ]}};
 win.HH_FOOD_VISION_V750.open(saved);
 assert.equal(registry.get('hhVisionDialog750').dataset.stage,'review','Saved AI meal opens directly into review step');
 const rows=registry.get('hhVisionItems750').children;
 assert.equal(rows.length,2);
 assert.equal(rows[0].tagName,'details','Ingredient cards must be native detail accordions');
 assert.equal(rows[0].open,false,'Ingredient details start collapsed');
 assert.equal(registry.get('hhVisionTotals750').children.length,3,'Summary must show calories and macro cards');
 assert.equal(registry.get('hhVisionDialog750').dataset.profile,'zsolt','Correct profile theme');

}
