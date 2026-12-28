// On-demand real Outlook folder hierarchy. All names remain provider-owned.
import {projectFolderTreeResult,validateFolderTreeAction} from './outlook-folder-tree-model.mjs?v=20261228-bootfix-2';
export function createOutlookFolderPanel({accountLabel,en=false,canCreate=false,request,onOpen,onBack,isActive=()=>true,doc=document}){
 const tr=(hu,english)=>en?english:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('section','','co-panel co-outlook-tree'),current=()=>root.isConnected&&isActive();
 function button(label,fn,cls='co-tool'){const b=make('button',label,cls);b.type='button';b.onclick=fn;return b}
 root.append(button(tr('‹ Mail','‹ Mail'),onBack),make('h2',tr('Outlook mappák','Outlook folders')),make('p',accountLabel,'co-caption'));
 let inFlight=false;
 const branch=(parent,ancestors=new Set())=>{
  const box=make('div','','co-outlook-branch'),status=make('p','','co-caption'),list=make('div','','co-outlook-list'),tools=make('div','','co-toolbar');
  status.setAttribute('role','status');
  let loaded=false,unknown=false;
  async function load(){
   if(inFlight||!current())return;inFlight=true;refresh.disabled=true;if(add)add.disabled=true;
   status.textContent=tr('Mappák betöltése…','Loading folders…');
   try{
    const a={action:'list',parent},data=projectFolderTreeResult(a,await request(a));
    if(!current())return;
    loaded=true;unknown=false;list.replaceChildren();
    for(const f of data.rows){
     if(ancestors.has(f.folder)||f.folder===parent)continue;
     const item=make('div','','co-outlook-item'),line=make('div','','co-outlook-line');
     const open=button(f.name,()=>onOpen(f),'co-tool co-outlook-open');
     open.dataset.outlookFolder=f.folder;
     const count=make('span',String(f.unread),'co-premium-count');count.title=tr('Olvasatlan levelek','Unread messages');
     line.append(open,count);item.append(line);
     if(f.children>0||canCreate){
      const sub=make('details','','co-outlook-sub'),summary=make('summary',tr('Almappák','Subfolders')+' ('+f.children+')');sub.append(summary);
      const child=branch(f.folder,new Set([...ancestors,f.folder]));sub.append(child.box);
      sub.ontoggle=()=>{if(sub.open&&!child.loaded())void child.load()};
      item.append(sub);
     }
     list.append(item);
    }
    status.textContent=data.complete?'':tr('Részleges mappalista.','Partial folder list.');
    if(!data.rows.length)status.textContent=tr('Nincs mappa.','No folders.');
   }catch(e){if(current())status.textContent=tr('A mappák nem érhetők el. Frissítsd a listát.','Folders unavailable. Refresh the list.')}
   finally{inFlight=false;refresh.disabled=false;if(add)add.disabled=unknown}
  }
  const refresh=button(tr('Frissítés','Refresh'),load),add=canCreate?button(parent===null?tr('+ Új mappa','+ New folder'):tr('+ Új almappa','+ New subfolder'),()=>form.hidden=false):null;
  tools.append(refresh);if(add)tools.append(add);
  const form=make('form','','co-compose-fields');form.hidden=true;
  const label=make('label',tr('Mappa neve','Folder name'),'co-compose-label'),input=make('input');input.type='text';input.maxLength=255;input.required=true;label.append(input);
  const save=make('button',tr('Létrehozás','Create'),'co-tool'),cancel=button(tr('Mégse','Cancel'),()=>{input.value='';form.hidden=true});save.type='submit';form.append(label,save,cancel);
  form.onsubmit=async e=>{
   e.preventDefault();if(!current()||inFlight||unknown||!canCreate)return;
   let a;try{a=validateFolderTreeAction({action:'create',parent,name:input.value.trim(),confirmed:true})}catch{status.textContent=tr('Adj meg érvényes mappanevet.','Enter a valid folder name.');return}
   if(!globalThis.confirm?.(tr('Létrehozod ezt a mappát az Outlookban?','Create this folder in Outlook?')+'\n'+accountLabel+'\n'+a.name))return;
   inFlight=true;save.disabled=cancel.disabled=refresh.disabled=add.disabled=true;let accepted=false;
   try{projectFolderTreeResult(a,await request(a));accepted=true;input.value='';form.hidden=true}
   catch(e){unknown=!['invalid_folder_tree_action','mail_write_disabled','mail_write_consent_required','provider_permission_denied','reauthentication_required','mail_action_rejected','provider_rate_limited','rate_limited'].includes(e?.message);if(current())status.textContent=unknown?tr('A létrehozás eredménye bizonytalan. Frissítsd a listát; ne ismételd meg automatikusan.','Creation outcome uncertain. Refresh the list; do not retry automatically.'):tr('A mappa nem jött létre. Ellenőrizd a jogosultságot és a nevet.','Folder not created. Check permission and name.')}
   finally{inFlight=false;save.disabled=cancel.disabled=refresh.disabled=false;add.disabled=unknown}
   if(accepted&&current())await load();
  };
  box.append(tools,form,status,list);return {box,load,loaded:()=>loaded};
 };
 const top=branch(null);root.append(top.box);return {root,load:top.load};
}
