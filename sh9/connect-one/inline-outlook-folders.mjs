// Inline folder presentation only. Exact provider IDs, original full-width reader.
import {accountViewPreferenceKey,normalizeWorkspacePreference,readWorkspaceFlag} from './account-workspace.mjs?v=20270102-1';
import {isProviderMailFolder} from './mail-folders.mjs?v=20261228-bootfix-2';
const HEX=/^#[0-9a-f]{6}$/i;
const PALETTE=['#d989b6','#b79cde','#e3c66e','#86acd9','#77cbc3','#88addb','#9bbd78','#e6c46d','#77cbc3'];
const NAMED=['állás','edzés','házi orvos, visionexpress','megrendelések','nav-tárhely','angol','oktatás','számlák','bank'];
const SYSTEM_NAMES=new Set(['inbox','beérkezett','beérkezett üzenetek','beérkezett levelek','junk email','junk e-mail','junk','levélszemét','spam','drafts','piszkozatok','sent items','sent','elküldött','elküldött elemek','deleted items','deleted','törölt','törölt elemek','trash','archive','archívum']);
export function isDisplaySystemFolder(name){return SYSTEM_NAMES.has(String(name).trim().toLocaleLowerCase('hu-HU'))}
export function defaultInlineFolderColor(name){
 const n=String(name).trim().toLocaleLowerCase('hu-HU'),i=NAMED.indexOf(n);if(i>=0)return PALETTE[i];
 let hash=0;for(const c of n)hash=(Math.imul(hash,31)+c.codePointAt(0))>>>0;return PALETTE[hash%PALETTE.length];
}
export function createInlineOutlookFolders({owner,profile,key,account,api,en=false,icon,storage,isActive,onClassic,onOpen,doc=document}){
 const tr=(hu,eng)=>en?eng:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('details','','co-inline-folders'),head=make('summary','','co-premium-folder co-inline-folder-toggle'),list=make('div','','co-inline-folder-list'),status=make('p','','co-caption co-inline-status');status.setAttribute('role','status');
 head.append(icon('folder'),make('span',tr('Outlook mappák','Outlook folders'),'co-premium-folder-name'),icon('chevron'));root.append(head,list,status);
 const active=()=>root.isConnected&&isActive(),prefKey=accountViewPreferenceKey(owner,profile,key),prefs=new Map();
 try{const raw=storage?.getItem(prefKey);if(raw&&raw.length<=180000){const rows=JSON.parse(raw);if(Array.isArray(rows)&&rows.length<=1000)for(const e of rows)if(Array.isArray(e)&&e.length===2&&typeof e[0]==='string'&&e[0].length<=520)prefs.set(e[0],normalizeWorkspacePreference(e[1]))}}catch{}
 const pref=id=>prefs.get(id)??{},save=(id,value)=>{if(!active()||prefs.size>=1000&&!prefs.has(id))return;prefs.set(id,normalizeWorkspacePreference(value));try{storage?.setItem(prefKey,JSON.stringify([...prefs]))}catch{}};
 const button=(txt,fn,cls)=>{const b=make('button',txt,cls);b.type='button';b.onclick=()=>{if(active())fn()};return b};
 const name=f=>pref(f.folder).label??f.name,color=f=>pref(f.folder).color??defaultInlineFolderColor(f.name);
 let started=false,busy=false,budget=30,seen=new Set(),allowed=false;
 const classic=button(tr('Mappakezelés','Manage folders'),onClassic,'co-inline-manage co-tool');classic.hidden=true;root.append(classic);
 function edit(f,container,label,glyph){
  if(container.querySelector('.co-inline-edit'))return;
  const form=make('form','','co-inline-edit'),title=make('label',tr('Megjelenítési név','Display name')),input=make('input');input.type='text';input.maxLength=120;input.value=name(f);title.append(input);
  const ctitle=make('label',tr('Szín','Color')),picker=make('input');picker.type='color';picker.value=color(f);ctitle.append(picker);
  const submit=make('button',tr('Mentés','Save'),'co-tool');submit.type='submit';form.append(title,ctitle,submit,button(tr('Mégse','Cancel'),()=>form.remove(),'co-tool'));
  form.onsubmit=e=>{e.preventDefault();if(!active())return;save(f.folder,{...pref(f.folder),label:input.value,color:picker.value});label.textContent=name(f);glyph.style.color=color(f);form.remove()};container.append(form);
 }
 function item(f,depth){
  const wrap=make('div','','co-inline-item'),line=make('div','','co-inline-line'),glyph=icon('folder'),label=make('span',name(f),'co-premium-folder-name'),count=make('span',String(f.unread),'co-premium-count');
  glyph.style.color=color(f);const hit=button('',()=>onOpen({...f,name:name(f)}),'co-premium-folder co-inline-hit');hit.dataset.folder=f.folder;hit.append(glyph,label,count);
  const settings=button('',()=>edit(f,wrap,label,glyph),'co-inline-edit-trigger');settings.setAttribute('aria-label',tr('Mappa szerkesztése: ','Edit folder: ')+f.name);settings.append(icon('settings'));
  line.append(hit,settings);wrap.append(line);
  if(f.children>0&&depth<8){const branch=make('div','','co-inline-branch');wrap.append(branch);return {wrap,branch}}
  return {wrap,branch:null};
 }
 async function load(parent,target,depth){
  if(!active()||depth>8)return;
  if(budget--<=0){target.append(button(tr('További almappák','More subfolders'),()=>{budget=30;target.replaceChildren();void load(parent,target,depth)},'co-tool'));return}
  try{
   const data=await api.outlookFolderTree(profile,account,{folderTreeAction:{action:'list',parent}});if(!active())return;
   if(!data.complete)target.append(make('p',tr('Részleges mappalista.','Partial folder list.'),'co-caption'));
   for(const f of data.rows){
    if(!isProviderMailFolder(f.folder)||seen.has(f.folder))continue;seen.add(f.folder);
    // Root system display names are already represented by the canonical rows.
    // Never use a display name to resolve a provider ID; descendants use exact IDs.
    if(depth===0&&isDisplaySystemFolder(f.name)){if(f.children>0)await load(f.folder,target,depth+1);continue}
    const {wrap,branch}=item(f,depth);target.append(wrap);if(branch)await load(f.folder,branch,depth+1);
   }
  }catch(e){if(active())target.append(button(tr('Mappák újratöltése','Retry folders'),()=>{target.replaceChildren();seen.clear();budget=30;void load(parent,target,depth)},'co-tool'))}
 }
 async function start(){
  if(!active()||busy||started)return;busy=true;status.textContent=tr('Mappák betöltése…','Loading folders…');
  try{
   allowed=await readWorkspaceFlag(profile,{url:new URL('./inline-folder-rollout.json',import.meta.url)});
   if(!active()||!root.open)return;
   if(!allowed){root.open=false;onClassic();return}
   started=true;classic.hidden=false;await load(null,list,0);
   if(active()&&!list.children.length)list.append(make('p',tr('Nincs egyedi mappa.','No custom folders.'),'co-caption'));
  }finally{busy=false;if(active())status.textContent=''}
 }
 root.ontoggle=()=>{if(root.open)void start()};
 return {root,open:()=>{root.open=true;void start()}};
}
