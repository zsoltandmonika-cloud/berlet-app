// Account-scoped presentation. No provider writes, auth changes or launcher cache writes.
import {isProviderMailFolder,MAIL_FOLDERS} from './mail-folders.mjs?v=20261228-bootfix-2';
const HEX=/^#[0-9a-f]{6}$/i;
const COLORS=['#d989b6','#b79cde','#e3c66e','#86acd9','#77cbc3','#88addb','#9bbd78','#e6c46d','#77cbc3'];
const names=['Állás','Edzés','Házi orvos, Visionexpress','Megrendelések','NAV-Tárhely','Angol','Oktatás','Számlák','Bank'];
const SYSTEM=[['inbox','Beérkezett üzenetek','Inbox','inbox'],['junkemail','Levélszemét','Junk','junk'],['drafts','Piszkozatok','Drafts','draft'],['sentitems','Elküldött elemek','Sent','sent'],['deleteditems','Törölt elemek','Deleted','trash'],['archive','Archívum','Archive','archive']];
const gmailSystem={INBOX:'inbox',SPAM:'junk',DRAFT:'draft',SENT:'sent',TRASH:'trash',ARCHIVE:'archive',STARRED:'star'};
export function accountViewPreferenceKey(owner,profile,key){
 if(typeof owner!=='string'||!owner||!['m','z'].includes(profile)||typeof key!=='string'||!key)throw Error('invalid_workspace_scope');
 return 'sho.co.account-workspace.v1:'+JSON.stringify([owner,profile,key]);
}
export function normalizeWorkspacePreference(value){
 const out={};if(!value||typeof value!=='object'||Array.isArray(value))return out;
 if(typeof value.label==='string'&&value.label.trim()&&value.label.length<=120&&!/[\x00-\x1f\x7f]/.test(value.label))out.label=value.label.trim();
 if(HEX.test(value.color??''))out.color=value.color;
 for(const k of ['favorite','hidden','hideName','hideCount','expanded'])if(typeof value[k]==='boolean')out[k]=value[k];
 if(Number.isSafeInteger(value.order)&&value.order>=0&&value.order<=10000)out.order=value.order;
 return out;
}
export function workspaceFlagAllows(value,profile){
 return !!value&&Object.keys(value).sort().join(',')==='enabled,profiles,schema'&&value.schema==='sho.co.account-workspace/1'&&value.enabled===true&&Array.isArray(value.profiles)&&value.profiles.length<=2&&new Set(value.profiles).size===value.profiles.length&&value.profiles.every(p=>['m','z'].includes(p))&&value.profiles.includes(profile);
}
export async function readWorkspaceFlag(profile,{fetcher=globalThis.fetch,signal,timeout=1400,url=new URL('./account-workspace-rollout.json',import.meta.url)}={}){
 const ctl=new AbortController(),cancel=()=>ctl.abort();
 if(signal?.aborted)return false;
 signal?.addEventListener('abort',cancel,{once:true});
 let timer;
 try{
  return await Promise.race([new Promise(resolve=>{timer=setTimeout(()=>{ctl.abort();resolve(false)},timeout)}),(async()=>{
   try{const response=await fetcher(url.href,{cache:'no-store',credentials:'omit',redirect:'error',signal:ctl.signal});if(!response.ok||ctl.signal.aborted)return false;const raw=await response.text();if(raw.length>1024||ctl.signal.aborted)return false;return workspaceFlagAllows(JSON.parse(raw),profile)}catch{return false}
  })()]);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
export function createAccountWorkspace({owner,profile,account,key,accountLabel,hero,icon,api,storage,en=false,isActive=()=>true,onSelect,onHome,onClassic,onManage,onCompose,onCalendar,doc=document}){
 const tr=(hu,english)=>en?english:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('section','','co-account-workspace'),pane=make('div','','aw-mail-pane'),left=make('aside','','aw-folders'),grid=make('div','','aw-grid');
 const current=()=>root.isConnected&&isActive(),prefKey=accountViewPreferenceKey(owner,profile,key),prefs=new Map();
 try{const raw=storage?.getItem(prefKey);if(raw&&raw.length<=180000){const rows=JSON.parse(raw);if(Array.isArray(rows)&&rows.length<=1000)for(const e of rows)if(Array.isArray(e)&&e.length===2&&typeof e[0]==='string'&&e[0].length<=520)prefs.set(e[0],normalizeWorkspacePreference(e[1]))}}catch{}
 const pref=id=>prefs.get(id)??{},set=(id,p)=>{if(!current()||prefs.size>=1000&&!prefs.has(id))return;prefs.set(id,normalizeWorkspacePreference(p));try{storage?.setItem(prefKey,JSON.stringify([...prefs]))}catch{}};
 const button=(label,fn,cls='aw-button',glyph=null)=>{const b=make('button',label,cls);b.type='button';b.onclick=()=>{if(current())fn()};if(glyph)b.prepend(icon(glyph));return b};
 const caption=(b,label)=>{b.setAttribute('aria-label',label);b.title=label;return b};
 const top=make('header','','aw-top'),back=caption(button('‹',onHome,'aw-back'),tr('Vissza a fiókokhoz','Back to accounts'));
 top.append(back,make('strong','Connect One','aw-brand'),button('Mail',()=>onSelect(selected),'aw-button aw-active','envelope'),button(tr('Naptár','Calendar'),onCalendar,'aw-button','calendar'));
 root.append(top);if(hero){hero.classList.add('aw-hero');root.append(hero)}
 const bar=make('div','','aw-accountbar'),title=make('strong',accountLabel,'aw-account-name');
 if(HEX.test(account.preferences?.color??''))bar.style.setProperty('--aw-account',account.preferences.color);
 const studio=caption(button('',()=>{editing=!editing;studio.setAttribute('aria-pressed',String(editing));draw()},'aw-button aw-icon','settings'),tr('Mappanézet szerkesztése','Edit folder view'));
 studio.setAttribute('aria-pressed','false');
 bar.append(icon('envelope'),title,studio);left.append(bar);
 const quick=make('div','','aw-quick'),tree=make('div','','aw-tree'),editor=make('div','','aw-editor'),status=make('p','','aw-status');status.setAttribute('role','status');editor.hidden=true;
 left.append(quick,tree,editor,status);
 const actions=make('div','','aw-actions');
 const system=make('details','','aw-system');system.append(make('summary',tr('Rendszermappák','System folders')));
 // Graph only exposes provider IDs for the tree. Never guess a system alias from a display name.
 // The canonical built-in routes retain their existing write, mark-read and draft semantics.
 if(account.provider!=='gmail')for(const [id,hu,eng,glyph] of SYSTEM)system.append(button(tr(hu,eng),()=>select({folder:id,name:tr(hu,eng),glyph}),'aw-system-row',glyph));
 if(account.provider!=='gmail')actions.append(system,button(tr('Mappakezelés','Manage folders'),onManage,'aw-text'));
 actions.append(button(tr('Klasszikus nézet','Classic view'),()=>onClassic(selected),'aw-text'),caption(button('',()=>void refresh(),'aw-button aw-icon','refresh'),tr('Frissítés','Refresh')));
 left.append(actions);grid.append(left,pane);root.append(grid);
 let selected=account.provider==='gmail'?{folder:'INBOX',name:tr('Beérkezett üzenetek','Inbox'),glyph:'inbox'}:{folder:'inbox',name:tr('Beérkezett üzenetek','Inbox'),glyph:'inbox'};
 let editing=false,loaded=false,inFlight=false,disposed=false,requestController=null;
 const branches=new Map(),known=new Map(),failed=new Set();let budget=20;
 const active=()=>current()&&!disposed;
 const nameOf=f=>pref(f.folder).label??f.name,colorOf=f=>pref(f.folder).color??COLORS[names.indexOf(f.name)]??'var(--aw-metal)';
 const glyphOf=f=>f.glyph??(account.provider==='gmail'?gmailSystem[f.folder]:'folder')??'folder';
 const visible=f=>editing||!pref(f.folder).hidden;
 const sort=rows=>rows.map((f,i)=>({f,i})).sort((a,b)=>(pref(a.f.folder).order??a.i*10)-(pref(b.f.folder).order??b.i*10)||a.i-b.i).map(x=>x.f);
 function select(f){if(!f||!active())return;selected={...f,name:nameOf(f)};editor.hidden=true;draw();onSelect(selected)}
 function edit(f,siblings){
  if(!active())return;editor.hidden=false;editor.replaceChildren(make('strong',f.name));
  const form=make('form','','aw-form'),label=make('label',tr('Megjelenítési név','Display name')),input=make('input');input.type='text';input.maxLength=120;input.value=pref(f.folder).label??f.name;label.append(input);
  const cLabel=make('label',tr('Mappa színe','Folder color')),color=make('input');color.type='color';color.value=HEX.test(colorOf(f))?colorOf(f):'#d9a8b8';cLabel.append(color);form.append(label,cLabel);
  const checks={};for(const [k,hu,eng] of [['favorite','Gyorselérés','Quick access'],['hidden','Mappa elrejtése','Hide folder'],['hideName','Név elrejtése','Hide name'],['hideCount','Számláló elrejtése','Hide count']]){
   const l=make('label',tr(hu,eng),'aw-check'),i=make('input');i.type='checkbox';i.checked=pref(f.folder)[k]===true;checks[k]=i;l.prepend(i);form.append(l);
  }
  const commands=make('div','','aw-editor-actions'),save=make('button',tr('Mentés','Save'),'aw-button aw-active');save.type='submit';commands.append(save,button(tr('Mégse','Cancel'),()=>{editor.hidden=true}));
  for(const [delta,label] of [[-1,'↑'],[1,'↓']])commands.append(caption(button(label,()=>{const list=sort(siblings),i=list.findIndex(x=>x.folder===f.folder),j=i+delta;if(j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];list.forEach((x,k)=>set(x.folder,{...pref(x.folder),order:k*10}));draw();edit(f,siblings)}),delta<0?tr('Mozgatás felfelé','Move up'):tr('Mozgatás lefelé','Move down')));
  commands.append(button(tr('Alaphelyzet','Reset'),()=>{set(f.folder,{});editor.hidden=true;draw()}));form.append(commands);
  form.onsubmit=e=>{e.preventDefault();if(!active())return;const next={...pref(f.folder),label:input.value,color:color.value};for(const k of Object.keys(checks))next[k]=checks[k].checked;set(f.folder,next);editor.hidden=true;draw()};editor.append(form);editor.scrollIntoView?.({block:'nearest'});
 }
 // Only presentation uses inbox-like display names; routing always uses the exact ID returned.
 const inboxLike=f=>/^(inbox|beérkezett(?: üzenetek| levelek)?)$/iu.test(f.name);
 const expanded=f=>pref(f.folder).expanded??inboxLike(f);
 function row(f,siblings,depth,ancestors){
  if(!visible(f)||ancestors.includes(f.folder))return null;
  const item=make('div','','aw-item'),line=make('div','','aw-row');line.style.setProperty('--aw-folder',colorOf(f));line.dataset.selected=String(selected.folder===f.folder);line.dataset.hiddenFolder=String(pref(f.folder).hidden===true);
  const hit=caption(button('',()=>select(f),'aw-hit',glyphOf(f)),nameOf(f));hit.dataset.folder=f.folder;
  if(!pref(f.folder).hideName||editing)hit.append(make('span',nameOf(f),'aw-name'));
  if(f.unread>0&&(!pref(f.folder).hideCount||editing))hit.append(make('span',String(f.unread),'aw-count'));
  hit.oncontextmenu=e=>{e.preventDefault();edit(f,siblings)};
  let timer=null,held=false;hit.addEventListener('pointerdown',e=>{held=false;if(e.button!==0)return;timer=setTimeout(()=>{held=true;edit(f,siblings)},550)});
  for(const event of ['pointerup','pointermove','pointercancel','pointerleave'])hit.addEventListener(event,()=>clearTimeout(timer));
  hit.onclick=()=>{if(held){held=false;return}select(f)};line.append(hit);
  if(f.children>0&&depth<6){const toggle=caption(button(expanded(f)?'⌄':'›',()=>{const open=!expanded(f);set(f.folder,{...pref(f.folder),expanded:open});draw();if(open&&!branches.has(f.folder))void load(f.folder,[...ancestors,f.folder])},'aw-toggle'),tr('Almappák: ','Subfolders: ')+nameOf(f));toggle.setAttribute('aria-expanded',String(expanded(f)));line.append(toggle)}
  if(editing)line.append(caption(button('⋯',()=>edit(f,siblings),'aw-toggle'),tr('Szerkesztés: ','Edit: ')+f.name));
  item.append(line);
  if(expanded(f)&&f.children>0&&depth<6){
   const sub=make('div','','aw-branch');if(branches.has(f.folder)){const list=branches.get(f.folder);for(const child of sort(list)){const el=row(child,list,depth+1,[...ancestors,f.folder]);if(el)sub.append(el)}}else sub.append(button(failed.has(f.folder)?tr('Újrapróbálás','Retry'):tr('Almappák betöltése','Load subfolders'),()=>void load(f.folder,[...ancestors,f.folder]),'aw-text'));item.append(sub)
  }
  return item;
 }
 function draw(){
  if(!active())return;tree.replaceChildren();quick.replaceChildren();
  const candidates=[...known.values()].filter(f=>!pref(f.folder).hidden),pinned=candidates.filter(f=>pref(f.folder).favorite===true),defaults=['Állás','Bank','Számlák','NAV-Tárhely'].map(n=>candidates.find(f=>f.name===n&&pref(f.folder).favorite!==false)).filter(Boolean);
  for(const f of (pinned.length?pinned:defaults).slice(0,8)){const b=caption(button('',()=>select(f),'aw-quick-tile','folder'),tr('Gyorselérés: ','Quick access: ')+nameOf(f));b.style.setProperty('--aw-folder',colorOf(f));if(!pref(f.folder).hideName)b.append(make('span',f.name==='NAV-Tárhely'&&!pref(f.folder).label?'NAV':nameOf(f)));quick.append(b)}
  quick.hidden=!quick.children.length;
  const list=branches.get(null)??[];
  // Keep the canonical Inbox immediately accessible, independent of provider labels.
  if(account.provider!=='gmail'){const inbox={folder:'inbox',name:tr('Beérkezett üzenetek','Inbox'),glyph:'inbox',unread:known.get('inbox')?.unread??0};const el=row(inbox,[inbox],0,[]);if(el)tree.append(el)}
  for(const f of sort(list)){const el=row(f,list,0,[]);if(el)tree.append(el)}
 }
 async function load(parent=null,ancestors=[]){
  if(!active()||inFlight||ancestors.length>6||budget<=0)return;budget--;inFlight=true;requestController=new AbortController();
  const signal=requestController.signal;status.textContent=tr('Mappák betöltése…','Loading folders…');
  try{
   let list,complete=true;
   if(account.provider==='gmail'){
    const labels=await api.gmailLabels(profile,account,{signal});list=labels.map(f=>({folder:f.id,name:f.name,children:0,unread:f.unread??0,glyph:gmailSystem[f.id]??'folder'}));
   }else{
    const result=await api.outlookFolderTree(profile,account,{folderTreeAction:{action:'list',parent},signal});list=result.rows.filter(f=>isProviderMailFolder(f.folder)&&f.folder!==parent&&!ancestors.includes(f.folder));complete=result.complete;
   }
   if(!active()||signal.aborted)return;branches.set(parent,list);failed.delete(parent);for(const f of list)known.set(f.folder,f);
   if(parent===null&&account.provider!=='gmail'){try{const unread=await api.folderCount(profile,account,{folder:'inbox',signal});if(active())known.set('inbox',{folder:'inbox',name:tr('Beérkezett üzenetek','Inbox'),glyph:'inbox',unread})}catch{}}
   loaded=true;status.textContent=complete?'':tr('Részleges mappalista.','Partial folder list.');draw();
  }catch(e){if(active()){failed.add(parent);status.textContent=tr('A mappák nem érhetők el. Frissíts vagy válts klasszikus nézetre.','Folders unavailable. Refresh or switch to classic view.');draw()}}
  finally{inFlight=false;requestController=null}
  if(!active())return;
  for(const f of (branches.get(parent)??[]))if(active()&&budget>0&&f.children>0&&expanded(f)&&!pref(f.folder).hidden&&!branches.has(f.folder))await load(f.folder,[...ancestors,f.folder]);
 }
 async function refresh(){if(inFlight||!active())return;branches.clear();known.clear();failed.clear();budget=20;await load();if(active())onSelect(selected)}
 return {root,pane,start:()=>{draw();return load()},setSelected:f=>{selected=f;draw()},isLoaded:()=>loaded,dispose:()=>{disposed=true;requestController?.abort()}};
}
