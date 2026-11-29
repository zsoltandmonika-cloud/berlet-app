'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const studioHTML=read('../recepttar-studio/index.html');
const studioJS=read('../recepttar-studio/app-cf-book-home-v5.js');
const studioBridge=read('../recepttar-studio/hh-nutrition-export-v1154.js');
const math=read('nutrition/hh-cookbook-portion-math-v1154.js');
const nutritionHTML=read('nutrition/index.html');
const importer=read('nutrition/hh-cookbook-import-v1154.js');
const core=read('nutrition/nutrition-preview-v592.js');
const bevitel=read('nutrition/hh-bevitel-premium-v643.js');
const art=read('nutrition/hh-diary-favorites-art-v1150.js');

test('All new and existing touched JavaScript parses',()=>{
 for(const [name,source] of Object.entries({studioJS,studioBridge,math,importer,core,bevitel,art}))
  assert.doesNotThrow(()=>new vm.Script(source,{filename:name+'.js'}),name);
});
test('320 g cooked-food proportional maths, no fabricated zero or ambiguous yield',()=>{
 const scope={window:{}};vm.runInNewContext(math,scope);
 const api=scope.window.HH_COOKBOOK_PORTION_MATH_V1154;
 const example={servings:'4 fő',finishedWeightGrams:1600,
  perServing:{kcal:400,protein_g:20,carbs_g:40,fat_g:12,fiber_g:4}};
 const out=api.calculate(example,320);
 assert.equal(out.grams,320);
 assert.equal(out.nutrients.kcal,320);
 assert.equal(out.nutrients.protein,16);
 assert.equal(out.nutrients.carbs,32);
 assert.equal(out.nutrients.fat,9.6);
 assert.equal(out.nutrients.fiber,3.2);
 assert.equal(api.servingCount('8 stangli'),8);
 for(const invalid of [
  {...example,finishedWeightGrams:undefined},
  {...example,finishedWeightGrams:0},
  {...example,servings:'4–6 fő'},
  {...example,perServing:{...example.perServing,kcal:undefined}},
  {...example,finishedWeightGrams:250}
 ])assert.throws(()=>api.calculate(invalid,320));
});
test('Food > Cookbook enters Studio in explicit profile-bound import mode only',()=>{
 assert.match(bevitel,/picked\.category===COOKBOOK_ID/);
 assert.match(bevitel,/\.\.\/\.\.\/recepttar-studio\//);
 assert.match(bevitel,/target\.searchParams\.set\('hhNutritionImport','1'\)/);
 assert.match(bevitel,/target\.searchParams\.set\('profile',profile\)/);
 assert.match(bevitel,/target\.searchParams\.set\('meal',selectedMeal\)/);
 assert.match(nutritionHTML,/id="hhBevitelRecipeStudioV1151"/);
 assert.match(nutritionHTML,/href="\.\.\/\.\.\/recepttar-studio\//);
});
test('Studio remains normally browsable, import mode requires explicit query and single card click',()=>{
 assert.match(studioHTML,/hh-cookbook-portion-math-v1154\.js/);
 assert.match(studioHTML,/hh-nutrition-export-v1154\.js/);
 assert.ok(studioHTML.indexOf('hh-cookbook-portion-math-v1154.js')<studioHTML.indexOf('app-cf-book-home-v5.js?v='));
 assert.ok(studioHTML.indexOf('app-cf-book-home-v5.js?v=')<studioHTML.indexOf('hh-nutrition-export-v1154.js'));
 assert.match(studioJS,/a\.dataset\.recipeId=r\.id/);
 assert.match(studioJS,/LENA_RECIPE_NUTRITION_EXPORT_V1154/);
 assert.match(studioHTML,/hhAdd320ButtonV1160/);
 assert.match(studioBridge,/source\(\)\?\.currentRecipeId\?\.\(\)/);
 assert.match(studioBridge,/importMode=params\.get\('hhNutritionImport'\)==='1'/);
 assert.match(studioBridge,/if\(importMode\)d\.addEventListener\('click',[\s\S]*?,true\)/);
 assert.match(studioBridge,/e\.target\.closest\('\.fav'\)/);
 assert.match(studioBridge,/HH_COOKBOOK_PORTION_MATH_V1154\.calculate\(n,320\)/);
 assert.match(studioBridge,/sessionStorage\.setItem\(storageKey,JSON\.stringify\(payload\)\)/);
 assert.doesNotMatch(studioBridge,/\.recordCookbookPortion\(/);
});
test('Cooked yield saves only after HealthHub verification; no assumption from recipe count',()=>{
 assert.match(studioHTML,/id="nutriFinishedWeightV1154"/);
 assert.match(studioHTML,/id="nutriSaveWeightV1154"/);
 assert.match(studioJS,/async function saveFinishedWeightV1154/);
 assert.match(studioJS,/HH_OWN_RECIPE_CLOUD_V1\.putValue\(NUTRI_KEY_PREFIX\+id,next\)/);
 assert.match(studioJS,/HH_OWN_RECIPE_CLOUD_V1\.getValue\(NUTRI_KEY_PREFIX\+id\)/);
 assert.match(studioJS,/finishedWeightGrams/);
});
test('Nutrition imports one profile-specific immutable snapshot using the existing diary',()=>{
 assert.match(nutritionHTML,/hh-cookbook-import-v1154\.js/);
 assert.match(core,/recordCookbookPortion:payload=>/);
 assert.match(core,/payload\?\.expectedProfile!==active/);
 assert.match(core,/id:recId,createdAt:now,updatedAt:now,date:localDate\(\)/);
 assert.match(core,/update\(d=>\{if\(!d\.entries\.some\(x=>x\.id===recId\)\)/);
 assert.match(core,/cookbookImport:\{token,recipeId:sourceId,finishedWeightGrams,grams,imageRef\}/);
 assert.match(importer,/api\.getProfile\(\)!==item\.profile/);
 assert.match(importer,/vault\.save\(item\.profile,item\.image\)/);
 assert.match(importer,/api\.recordCookbookPortion/);
 assert.match(importer,/sessionStorage\.removeItem\(KEY\)/);
 assert.match(importer,/item\.grams!==320/);
 assert.match(importer,/8\*60\*1000/);
});
test('Imported image in same blue/pink Golden Glassy diary frame, fallback for PDF',()=>{
 assert.match(art,/entry\.cookbookImport\?\.recipeId/);
 assert.match(art,/imageRef:entry\.cookbookImport\.imageRef\|\|null/);
 assert.match(art,/scope:'personal'/);
 assert.match(studioBridge,/imageMissing:!image/);
 assert.match(studioBridge,/imageMissingReason/);
 assert.match(importer,/item\.imageMissing/);
 assert.match(nutritionHTML,/hh-diary-favorites-art-v1150\.css/);
});

test('Early tap uses existing cloud nutrition once and preserves the 320 g profile-bound snapshot',async()=>{
 const entries=new Map(),notices=[],navigations=[];
 const record={id:'recipe-1',servings:'4 fő',finishedWeightGrams:1600,perServing:{kcal:400,protein_g:20,carbs_g:40,fat_g:12,fiber_g:4}};
 let calls=0,local=null,fail=false;
 const node={style:{},setAttribute(){},set textContent(v){notices.push(v)}};
 const d={body:{dataset:{},prepend(){}},getElementById:id=>id==='hhRecipeImportStatusV1154'?node:null,addEventListener(){},querySelector(){return null}};
 const w={location:{search:'?hhNutritionImport=1&profile=monika&meal=Ebéd',href:'https://example.test/berlet-app/recepttar-studio/',assign:v=>navigations.push(v)},sessionStorage:{setItem:(k,v)=>entries.set(k,v)},crypto:{randomUUID:()=>String(navigations.length+1)},
 LENA_RECIPE_NUTRITION_EXPORT_V1154:{recipe:id=>({id,title:'Test recipe'}),nutrition:()=>local,photo:async()=>null,showRecipe(){}},
 LENA_NUTRI_STANDARD_CONTEXT_V1155:{getCloudNutrition:async id=>{calls++;assert.equal(id,'recipe-1');if(fail)throw Error('offline');return record;}}};
 const scope={window:w,document:d,URL,URLSearchParams,console};vm.runInNewContext(math,scope);vm.runInNewContext(studioBridge,scope);
 const bridge=w.HH_LENA_COOKBOOK_IMPORT_V1160;
 await bridge.choose('recipe-1');
 assert.equal(calls,1);assert.equal(navigations.length,1);
 const item=JSON.parse(entries.get('hh:recipe-studio:handoff:v1154'));
 assert.equal(item.profile,'monika');assert.equal(item.meal,'Ebéd');assert.equal(item.grams,320);assert.equal(item.nutrients.kcal,320);assert.equal(item.nutrients.protein,16);assert.equal(item.nutrients.fiber,3.2);
 local=record;await bridge.choose('recipe-1');assert.equal(calls,1);assert.equal(navigations.length,2);
 local=null;fail=true;await bridge.choose('recipe-1');assert.equal(calls,2);assert.equal(navigations.length,2);assert.match(notices.at(-1),/szinkronja nem érhető el/);
});

test('Cookbook header search shortcut and keyboard-aware result navigation',()=>{
 const source=studioHTML.match(/<script id="lenaBookManualSearchV1">([\s\S]*?)<\/script>/)[1];
 assert.match(studioHTML,/id="bookSearchShortcutV1"/);
 assert.match(studioHTML,/enterkeyhint="search"/);
 const handlers={},classes=new Set(),timers=new Map(),scrolls=[];let seq=0;
 const el=(key,extra={})=>({addEventListener(e,fn){handlers[key+':'+e]=fn},...extra});
 const card={getBoundingClientRect:()=>({top:500}),querySelector:()=>({textContent:'Penne'})};
 const grid=el('grid',{children:[card],querySelector:()=>grid.children[0]||null}),home={hidden:false},header={getBoundingClientRect:()=>({bottom:75})},shortcut=el('shortcut');
 const doc={activeElement:null,documentElement:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}},getElementById(id){return {search:field,bookSearchShortcutV1:shortcut,homeView:home,grid}[id]},querySelector(q){return q==='.app-header'?header:null},addEventListener(e,fn){handlers['doc:'+e]=fn}};
 const field=el('field',{value:'',focus(){doc.activeElement=field;handlers['field:focus']()},blur(){doc.activeElement=null;handlers['field:blur']()},select(){}});
 const win={scrollY:900,scrollTo(p){scrolls.push(p)},addEventListener(e,fn){handlers['win:'+e]=fn}};
 const flush=()=>{for(const [id,fn] of [...timers])if(timers.delete(id))fn()};
 vm.runInNewContext(source,{document:doc,window:win,setTimeout:fn=>{timers.set(++seq,fn);return seq},clearTimeout:id=>timers.delete(id)});
 handlers['shortcut:click']();assert.equal(scrolls[0].top,0);assert.equal(doc.activeElement,field);
 field.value='pen';handlers['field:input']({isTrusted:true,inputType:'insertText'});assert.equal(doc.activeElement,field);
 handlers['field:keydown']({key:'Enter',preventDefault(){}});flush();assert.equal(doc.activeElement,null);assert.equal(scrolls.at(-1).top,1319);assert.equal(classes.size,0);
 handlers['shortcut:click']();field.value='Penne';handlers['field:input']({isTrusted:true,inputType:'insertReplacementText'});flush();assert.equal(doc.activeElement,null);
 handlers['shortcut:click']();handlers['field:input']({isTrusted:false,inputType:'insertReplacementText'});assert.equal(doc.activeElement,field);
 handlers['grid:click']({target:{closest:q=>q==='.card'?card:null}});assert.equal(doc.activeElement,null);
 handlers['shortcut:click']();grid.children=[];field.value='missing';handlers['field:keydown']({key:'Enter',preventDefault(){}});flush();assert.equal(doc.activeElement,null);assert.equal(timers.size,0);assert.equal(classes.size,0);
});

test('Universal Golden Master preserves complete recipe and Nutrition flow',()=>{
 const js=read('../recepttar-studio/golden-master-pilot-v1.js');
 const css=read('../recepttar-studio/golden-master-pilot-v1.css');
 assert.match(css,/100dvh - var\(--book-header-h,76px\) - var\(--book-nav-h,68px\)/);
 assert.match(css,/overflow-y:auto/);
 assert.match(studioHTML,/id="goldenMasterV1" hidden/);
 assert.match(studioJS,/LENA_GOLDEN_MASTER_PILOT_V1\?\.show\(id\)/);
 const W={LENA_RECIPES:[],LENA_READABLE:{}};
 vm.runInNewContext(read('../recepttar-studio/csabai-burgonyaleves-2026.js'),{window:W});
 const r=W.LENA_RECIPES[0],d=W.LENA_READABLE[r.id],classes=new Set(),nodes=new Map(),mode=[];
 const node=()=>({hidden:true,textContent:'',children:[],classList:{add:v=>classes.add(v),remove:v=>classes.delete(v)},replaceChildren(){this.children=[]},append(...v){this.children.push(...v)},click(){this.onclick?.()},scrollIntoView(){}});
 const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)},createElement(){return node()},addEventListener(){}};
 const loc={search:''},w={scrollTo(){},addEventListener(){}};
 vm.runInNewContext(js,{document:doc,window:w,location:loc,URLSearchParams,getRecipe:id=>id===r.id?r:id==='new-recipe'?{id,title:'New recipe',file:'new.jpg',mime:'image/jpeg'}:null,getReadable:id=>id===r.id?d:{status:'verified',ingredients:['1 kg burgonya'],steps:['Főzd meg.']},getNutrition:()=>({perServing:{kcal:0,protein_g:12.3,carbs_g:null,fat_g:5,fiber_g:2}}),bookNutriNumber:v=>v==null?null:Number(v),currentId:null,setMode:m=>mode.push(m),requestAnimationFrame:f=>f()});
 const api=w.LENA_GOLDEN_MASTER_PILOT_V1,by=doc.getElementById.bind(doc);
 assert.equal(api.show(r.id),true);assert.equal(by('goldenMasterV1').hidden,false);
 assert.equal(by('gmIngredientsV1').children.length,17);assert.equal(by('gmStepsV1').children.length,8);
 assert.equal(by('gmServingsV1').textContent,'12–14 fő');assert.equal(by('gmTimeV1').textContent,'55–65 perc');
 assert.equal(by('gmNutriGridV1').children[0].children[1].textContent,'0 kcal');
 assert.equal(by('gmNutriGridV1').children[2].children[1].textContent,'–');
 by('gmFullV1').click();assert.equal(mode.at(-1),'readable');assert.equal(by('goldenMasterV1').hidden,true);
 by('goldenMasterReturnV1').click();assert.equal(by('goldenMasterV1').hidden,false);
 by('gmOriginalV1').click();assert.equal(mode.at(-1),'original');
 assert.equal(api.show('new-recipe'),true);assert.equal(by('gmIngredientsV1').children.length,1);assert.equal(by('gmServingsV1').textContent,'–');assert.equal(by('gmHeroV1').src,'new.jpg');
 assert.equal(api.show('other'),false);assert.equal(classes.size,0);
 loc.search='?hhNutritionImport=1';assert.equal(api.show(r.id),false);assert.equal(by('goldenMasterV1').hidden,true);
});

test('Golden Master import validates complete data, duplicates and theme selection without saving',()=>{
 const js=read('../recepttar-studio/golden-master-import-v1.js');
 const nodes=new Map(),storage=new Map(),root={dataset:{}};
 const doc={documentElement:root,getElementById(id){if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',open:false,showModal(){this.open=true},close(){this.open=false}});return nodes.get(id)}};
 const w={};vm.runInNewContext(js,{document:doc,window:w,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 const api=w.LENA_GOLDEN_IMPORT_V1;
 const data={title:'Gulyásleves',category:'Levesek',servings:'4 fő',time:'90 perc',difficulty:'',ingredients:['1 kg burgonya','500 g hús'],steps:['Készítsd elő.','Főzd meg.'],notes:['Pontos mennyiségek']};
 const draft=api.parse(JSON.stringify(data));assert.equal(JSON.stringify(draft),JSON.stringify(data));
 assert.equal(api.duplicate(draft,[{title:'GULYASLEVES'}]).title,'GULYASLEVES');
 assert.equal(api.duplicate(draft,[{title:'Gulyásleves',deleted:true}]),null);
 assert.throws(()=>api.parse('invalid JSON'));assert.throws(()=>api.parse(JSON.stringify({...data,ingredients:[]})));
 assert.throws(()=>api.parse(JSON.stringify({...data,steps:[{html:'x'}]})));
 assert.equal(api.applyTheme('christmas'),'christmas');assert.equal(root.dataset.cookbookTheme,'christmas');
 assert.equal(api.applyTheme('unknown'),'golden');assert.equal(root.dataset.cookbookTheme,'golden');
 assert.match(studioJS,/LENA_GOLDEN_MASTER_PILOT_V1\?\.decorateCard/);
 assert.match(studioJS,/async function studioCardBlob\(d\)/);
 assert.match(studioHTML,/id="gmImportDialogV1"/);
});
