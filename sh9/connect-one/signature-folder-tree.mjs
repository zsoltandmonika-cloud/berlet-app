// Presentation-only Outlook tree. Provider IDs remain the sole routing identity.
import {projectFolderTreeResult} from './outlook-folder-tree-model.mjs?v=20261228-bootfix-2';
import {isProviderMailFolder} from './mail-folders.mjs?v=20261228-bootfix-2';
const HEX=/^#[0-9a-f]{6}$/i;
const PALETTE=['#DCA5B8','#9FCFC9','#AABCE6','#C1B5DD','#A9C6A7','#D3BAC7','#A9C9DB','#D5CEDB'];
export function folderPreferenceKey(owner,profile,account){
 if(typeof owner!=='string'||!owner||!['m','z'].includes(profile)||typeof account!=='string'||!account)throw Error('invalid_folder_scope');
 return 'sho.co.folder-view.v1:'+JSON.stringify([owner,profile,account]);
}
export function normalizeFolderPreference(v){
 const p={};if(!v||typeof v!=='object'||Array.isArray(v))return p;
 if(typeof v.label==='string'&&v.label.trim()&&v.label.length<=120&&!/[\x00-\x1f\x7f]/.test(v.label))p.label=v.label.trim();
 if(HEX.test(v.color??''))p.color=v.color;
 for(const k of ['hidden','hideName','hideCount','favorite','expanded'])if(typeof v[k]==='boolean')p[k]=v[k];
 if(Number.isSafeInteger(v.order)&&Math.abs(v.order)<=10000)p.order=v.order;
 return p;
}
export function readFolderPreferences(storage,key){
 const prefs=new Map();
 try{const raw=storage?.getItem(key);if(!raw||raw.length>180000)return prefs;
 const entries=JSON.parse(raw);if(!Array.isArray(entries)||entries.length>1000)return prefs;
 for(const entry of entries)if(Array.isArray(entry)&&entry.length===2&&isProviderMailFolder(entry[0]))prefs.set(entry[0],normalizeFolderPreference(entry[1]));
 }catch{}return prefs;
}
export function createSignatureFolderTree({owner,profile,account,storage,en=false,request,onOpen,onManage,isActive=()=>true,icon,doc=document}){
 const tr=(hu,english)=>en?english:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('section','','co-signature-folders'),key=folderPreferenceKey(owner,profile,account),prefs=readFolderPreferences(storage,key);
 let disposed=false,restoreBudget=12;const current=()=>!disposed&&root.isConnected&&isActive(),branches=new Map(),known=new Map(),pending=new Map(),failed=new Set();
 let editing=false,loaded=false,selected=null;
 const pref=id=>prefs.get(id)??{};
 const persist=(id,value)=>{if(!current())return;const clean=normalizeFolderPreference(value);
 if(prefs.size<1000||prefs.has(id))prefs.set(id,clean);try{storage?.setItem(key,JSON.stringify([...prefs]))}catch{status.textContent=tr('A beállítás csak ebben a munkamenetben marad meg.','Preference retained in this session only.')}};
 const button=(label,fn,cls='co-sf-control')=>{const b=make('button',label,cls);b.type='button';b.onclick=()=>{if(current())fn()};return b};
 const decorate=(el,name)=>{const svg=icon?.(name);if(svg)el.prepend(svg);return el};
 const title=make('span',tr('Mappák','Folders'),'co-sf-title'),toolbar=make('div','','co-sf-toolbar');
 const studio=decorate(button('',()=>{editing=!editing;studio.setAttribute('aria-pressed',String(editing));draw()},'co-sf-control co-sf-studio'),'settings');
 studio.title=tr('Mappanézet szerkesztése','Edit folder view');studio.setAttribute('aria-label',studio.title);studio.setAttribute('aria-pressed','false');
 const refresh=decorate(button('',()=>{if(pending.size)return;restoreBudget=12;branches.clear();known.clear();failed.clear();draw();void load(null,[],true)},'co-sf-control'),'refresh');refresh.title=tr('Mappák frissítése','Refresh folders');refresh.setAttribute('aria-label',refresh.title);
 toolbar.append(title,studio,refresh);
 const quick=make('div','','co-sf-quick'),tree=make('div','','co-sf-tree'),status=make('p','','co-sf-status');status.setAttribute('role','status');
 const editor=make('div','','co-sf-editor');editor.hidden=true;
 const manage=button(tr('+ Új mappa / mappakezelés','+ New folder / manage folders'),()=>onManage(),'co-sf-manage');
 root.append(toolbar,quick,tree,status,editor,manage);
 function styleOf(f){
  let h=0;for(const c of f.folder)h=(h*31+c.charCodeAt(0))>>>0;
  return pref(f.folder).color??PALETTE[h%PALETTE.length];
 }
 const nameOf=f=>pref(f.folder).label??f.name;
 const inboxName=f=>/^(inbox|beérkezett( üzenetek| levelek)?)$/i.test(f.name.trim());
 function open(f){if(!current())return;selected=f.folder;onOpen({...f,name:nameOf(f)})}
 function siblings(parent){return (branches.get(parent)?.rows??[]).map((f,i)=>({f,i})).sort((a,b)=>
  (pref(a.f.folder).order??a.i*10)-(pref(b.f.folder).order??b.i*10)||a.i-b.i).map(x=>x.f)}
 function openEditor(f,parent){
  if(!current())return;editor.replaceChildren();editor.hidden=false;
  editor.append(make('strong',f.name,'co-sf-editor-title'),make('p',tr('Csak a Connect One megjelenítését módosítja.','Changes the Connect One presentation only.'),'co-sf-status'));
  const v=pref(f.folder),form=make('form','','co-sf-form');
  const label=make('label',tr('Megjelenítési név','Display name')),input=make('input');input.type='text';input.maxLength=120;input.placeholder=f.name;input.value=v.label??'';label.append(input);
  const colorLabel=make('label',tr('Ikon színe','Icon color')),color=make('input');color.type='color';color.value=styleOf(f);colorLabel.append(color);
  form.append(label,colorLabel);
  const checks={};for(const [k,hu,eng] of [['favorite','Gyorselérés','Quick access'],['hidden','Mappa elrejtése','Hide folder'],['hideName','Név elrejtése','Hide name'],['hideCount','Számláló elrejtése','Hide count']]){
   const l=make('label','','co-sf-check'),i=make('input');i.type='checkbox';i.checked=v[k]===true;checks[k]=i;l.append(i,make('span',tr(hu,eng)));form.append(l);
  }
  const actions=make('div','','co-sf-edit-actions'),save=make('button',tr('Mentés','Save'),'co-sf-control');save.type='submit';
  actions.append(save,button(tr('Mégse','Cancel'),()=>{editor.hidden=true;editor.replaceChildren()}));
  for(const [delta,txt] of [[-1,'↑'],[1,'↓']]){
   const move=button(txt,()=>{const all=siblings(parent),index=all.findIndex(x=>x.folder===f.folder),other=index+delta;if(other<0||other>=all.length)return;
    [all[index],all[other]]=[all[other],all[index]];all.forEach((r,i)=>persist(r.folder,{...pref(r.folder),order:i*10}));draw();openEditor(f,parent)});
   move.setAttribute('aria-label',delta<0?tr('Mozgatás felfelé','Move up'):tr('Mozgatás lefelé','Move down'));actions.append(move);
  }
  actions.append(button(tr('Alaphelyzet','Reset'),()=>{persist(f.folder,{});editor.hidden=true;editor.replaceChildren();draw()}));
  form.append(actions);form.onsubmit=e=>{e.preventDefault();if(!current())return;const next={...pref(f.folder),label:input.value,color:color.value};for(const k of Object.keys(checks))next[k]=checks[k].checked;persist(f.folder,next);editor.hidden=true;editor.replaceChildren();draw()};
  editor.append(form);editor.scrollIntoView?.({block:'nearest'});
 }
 function isExpanded(f,parent){return pref(f.folder).expanded??(parent===null&&inboxName(f))}
 function drawBranch(parent,ancestors,depth){
  const list=make('div','','co-sf-branch');if(depth>8)return list;
  for(const f of siblings(parent)){
   if(ancestors.includes(f.folder))continue;
   const v=pref(f.folder);if(v.hidden&&!editing)continue;
   const item=make('div','','co-sf-item'),line=make('div','','co-sf-line');line.dataset.hiddenFolder=String(v.hidden===true);
   const expanded=f.children>0&&isExpanded(f,parent);
   if(f.children>0){
    const toggle=decorate(button('',()=>{const next=!isExpanded(f,parent);persist(f.folder,{...pref(f.folder),expanded:next});draw();if(next)void load(f.folder,[...ancestors,f.folder])},'co-sf-toggle'),'chevron');
    toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-label',(expanded?tr('Összecsukás: ','Collapse: '):tr('Lenyitás: ','Expand: '))+f.name);line.append(toggle);
   }else line.append(make('span','','co-sf-toggle-spacer'));
   const row=decorate(button('',()=>open(f),'co-sf-row'),inboxName(f)?'inbox':'folder');row.style.setProperty('--co-folder-color',styleOf(f));row.dataset.folder=f.folder;
   row.setAttribute('aria-label',nameOf(f));row.title=f.name;row.dataset.selected=String(selected===f.folder);
   const caption=make('span',nameOf(f),'co-sf-name');caption.hidden=v.hideName===true&&!editing;row.append(caption);
   if(f.unread>0&&(!v.hideCount||editing))row.append(make('span',String(f.unread),'co-sf-count'));
   row.oncontextmenu=e=>{e.preventDefault();if(current())openEditor(f,parent)};
   let timer=null,held=false;const cancel=()=>{if(timer!==null)clearTimeout(timer);timer=null};
   row.addEventListener('pointerdown',e=>{held=false;if(e.button!==0)return;cancel();timer=setTimeout(()=>{timer=null;if(current()){held=true;openEditor(f,parent)}},550)});
   for(const event of ['pointerup','pointercancel','pointerleave','pointermove'])row.addEventListener(event,cancel);
   row.onclick=()=>{if(held){held=false;return}open(f)};
   line.append(row);if(editing){const edit=button('⋯',()=>openEditor(f,parent),'co-sf-control co-sf-edit');edit.setAttribute('aria-label',tr('Szerkesztés: ','Edit: ')+f.name);line.append(edit)}
   item.append(line);
   if(expanded){if(branches.has(f.folder))item.append(drawBranch(f.folder,[...ancestors,f.folder],depth+1));else if(depth<8){const retry=button(failed.has(f.folder)?tr('Almappák újrapróbálása','Retry subfolders'):tr('Almappák betöltése','Load subfolders'),()=>void load(f.folder,[...ancestors,f.folder]),'co-sf-manage');retry.disabled=pending.has(f.folder);item.append(retry)}}
   list.append(item);
  }return list;
 }
 function draw(){
  if(!current())return;tree.replaceChildren(drawBranch(null,[],0));quick.replaceChildren();
  const candidates=[...known.values()].filter(f=>!pref(f.folder).hidden);
  const pinned=candidates.filter(f=>pref(f.folder).favorite===true).slice(0,8);
  const suggested=['Állás','Bank','Számlák','NAV-Tárhely'].map(n=>candidates.find(f=>f.name===n&&pref(f.folder).favorite!==false)).filter(Boolean);
  for(const f of (pinned.length?pinned:suggested).slice(0,8)){
   const tile=decorate(button('',()=>open(f),'co-sf-tile'),'folder');tile.style.setProperty('--co-folder-color',styleOf(f));tile.title=f.name;tile.setAttribute('aria-label',nameOf(f));if(!pref(f.folder).hideName)tile.append(make('span',nameOf(f),'co-sf-name'));if(f.unread>0&&!pref(f.folder).hideCount)tile.append(make('span',String(f.unread),'co-sf-tile-count'));quick.append(tile);
  }
  quick.hidden=!quick.children.length;
 }
 async function load(parent=null,ancestors=[],force=false){
  if(!current()||ancestors.length>8||pending.has(parent)||(!force&&branches.has(parent)))return;
  if(pending.size>=2)return;
  const controller=new AbortController();pending.set(parent,controller);
  status.textContent=tr('Mappák betöltése…','Loading folders…');
  try{
   const action={action:'list',parent},data=projectFolderTreeResult(action,await request(action,controller.signal));
   if(!current()||controller.signal.aborted)return;
   const rows=data.rows.filter(f=>!ancestors.includes(f.folder)&&f.folder!==parent);
   failed.delete(parent);branches.set(parent,{rows,complete:data.complete});known.clear();for(const b of branches.values())for(const f of b.rows)known.set(f.folder,f);
   loaded=true;draw();status.textContent=data.complete?'':tr('Részleges mappalista.','Partial folder list.');
   if(parent===null&&!rows.length)status.textContent=tr('Nincs mappa.','No folders.');
  }catch{if(current()){failed.add(parent);status.textContent=tr('A mappák nem érhetők el. Frissítsd a listát.','Folders unavailable. Refresh the list.')}}
  finally{pending.delete(parent);if(current())draw()}
  if(!current())return;
  // Only restore explicitly expanded branches; never traverse closed subtrees.
  for(const f of (branches.get(parent)?.rows??[])){
   if(!current())break;
   if(f.children>0&&isExpanded(f,parent)&&!pref(f.folder).hidden&&!ancestors.includes(f.folder)&&ancestors.length<8&&restoreBudget>0&&!branches.has(f.folder)){restoreBudget--;await load(f.folder,[...ancestors,f.folder])}
  }
 }
 return {root,load:()=>load(),loaded:()=>loaded,dispose:()=>{disposed=true;for(const c of pending.values())c.abort();pending.clear()}};
}
