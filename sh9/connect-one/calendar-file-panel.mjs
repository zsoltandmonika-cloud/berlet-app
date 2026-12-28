// Native calendar files, no cloud URL substitution. Explicit, separate
// attachment operations on a saved event. Refresh revision after each write.
import {downloadAttachment,projectAttachmentList,projectAttachmentFile} from './mail-attachments.mjs';
export const EVENT_FILE_MAX=2*1024*1024;
export async function encodeEventFile(f){
 if(!f||typeof f.name!=='string'||!f.name.trim()||f.name.length>180||/[\x00-\x1f\x7f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(f.name)||/^[. ]|[. ]$/.test(f.name)||!Number.isSafeInteger(f.size)||f.size<1)throw Error('invalid_calendar_attachment');
 if(f.size>EVENT_FILE_MAX)throw Error('attachment_too_large');
 const bytes=new Uint8Array(await f.arrayBuffer());
 if(bytes.length!==f.size)throw Error('invalid_calendar_attachment');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {name:f.name,size:f.size,contentBytes:btoa(binary)};
}
export function createCalendarFiles({provider,eventId,en=false,request,isActive=()=>true,doc=document}){
 const tr=(hu,english)=>en?english:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('details','','co-calendar-label-panel co-calendar-files');root.append(make('summary',tr('📎 Csatolmányok','📎 Attachments')));
 if(provider==='gmail'){root.append(make('p',tr('A Google Naptár nem támogat közvetlen fájlcsatolást. Megosztott linket nem hozunk létre.','Google Calendar does not support direct binary attachments. No shared links will be created.'),'co-caption'));return root}
 if(!eventId){root.append(make('p',tr('Előbb mentsd az eseményt. Utána csatolhatsz fájlokat.','Save the event first, then attach files.'),'co-caption'));return root}
 const status=make('p','','co-caption'),list=make('div','','co-mail-attachment-list'),picker=make('input'),label=make('label',tr('+ Fájlok kiválasztása','+ Choose files'),'co-compose-label'),upload=make('button',tr('Csatolás','Attach'),'co-tool'),refresh=make('button',tr('Frissítés','Refresh'),'co-tool');
 status.setAttribute('role','status');picker.type='file';picker.multiple=true;label.append(picker);upload.type=refresh.type='button';root.append(status,list,label,upload,refresh,make('p',tr('Legfeljebb 2 MiB fájlonként. A csatolás külön szolgáltatói művelet.','Up to 2 MiB per file. Attaching is a separate provider operation.'),'co-caption'));
 let busy=false,uncertain=false,state=null,loaded=false;
 function update(){
  picker.disabled=upload.disabled=busy||uncertain||state?.mutable!==true;
  if(!picker.disabled)upload.disabled=!picker.files?.length;
  refresh.disabled=busy;
  for(const b of list.querySelectorAll('button'))b.disabled=busy||uncertain;
 }
 const current=()=>root.isConnected&&isActive();
 function show(){
  list.replaceChildren();
  if(!state)return;
  for(const f of state.rows){
   const row=make('div','','co-mail-attachment-row');row.append(make('span',f.name+' · '+Math.ceil(f.size/1024)+' KB'));
   if(f.downloadable){const b=make('button',tr('Letöltés','Download'),'co-tool');b.type='button';b.onclick=()=>perform(async()=>{const result=await request({action:'download',eventId,attachmentId:f.id});if(current())downloadAttachment(projectAttachmentFile(result,f.id),doc)});row.append(b)}
   if(state.mutable&&!f.isInline){const b=make('button',tr('Eltávolítás','Remove'),'co-tool');b.type='button';b.onclick=()=>{
    if(!globalThis.confirm?.(tr('Eltávolítod a csatolmányt?','Remove attachment?')+'\n'+f.name))return;
    void perform(async()=>{const r=await request({action:'detach',eventId,attachmentId:f.id,expectedRevision:state.revision,confirmed:true,scope:'event'});if(r?.accepted!==true)throw Error('calendar_write_outcome_unknown');await read()});
   };row.append(b)}
   list.append(row);
  }
  if(!state.rows.length)list.append(make('p',tr('Nincs fájlcsatolmány.','No file attachments.'),'co-caption'));
  if(!state.mutable)list.append(make('p',tr('Az esemény fájljai csak olvashatók.','Event files are read-only.'),'co-caption'));
  if(!state.complete)list.append(make('p',tr('Részleges lista.','Partial list.'),'co-caption'));
 }
 async function read(){
  const data=await request({action:'list',eventId});
  if(!current())return;
  if(typeof data?.revision!=='string'||typeof data.mutable!=='boolean')throw Error('invalid_calendar_attachment');
  state={...projectAttachmentList(data),revision:data.revision,mutable:data.mutable};
  uncertain=false;loaded=true;show();
 }
 async function perform(task){
  if(busy||!current())return;
  busy=true;update();status.textContent=tr('Feldolgozás…','Working…');
  try{await task();if(current())status.textContent=''}
  catch(e){if(current()){
   // A successful earlier upload followed by a failed refresh must not
   // invite a repeat of the same batch. Require explicit refresh.
   uncertain=true;status.textContent=tr('A művelet nem zárult le biztosan. Frissítsd a listát; ne ismételd automatikusan.','Operation not confirmed. Refresh the list; do not retry automatically.');
  }}
  finally{busy=false;update()}
 }
 picker.onchange=update;
 refresh.onclick=()=>perform(read);
 root.ontoggle=()=>{if(root.open&&!loaded)void perform(read)};
 upload.onclick=()=>{
  const selected=[...picker.files];
  if(!selected.length||selected.length>10||selected.some(f=>!f.size||f.size>EVENT_FILE_MAX)){status.textContent=tr('Legfeljebb 10 fájl, fájlonként 2 MiB.','Up to 10 files, 2 MiB per file.');return}
  if(!globalThis.confirm?.(tr('Csatolod a kijelölt fájlokat?','Attach the selected files?')+'\n'+selected.map(f=>f.name).join('\n')))return;
  picker.value='';
  void perform(async()=>{
   const encoded=[];for(const f of selected)encoded.push(await encodeEventFile(f));
   for(const file of encoded){
    if(!current())return;
    const r=await request({action:'add',eventId,expectedRevision:state.revision,scope:'event',confirmed:true,file});
    if(r?.accepted!==true)throw Error('calendar_write_outcome_unknown');
    await read();
    if(!state?.mutable)throw Error('calendar_event_not_editable');
   }
  });
 };
 update();return root;
}
