import {departureReminderMinutes,departureReminderDraft} from './calendar-travel.mjs?v=20261228-2';
// Calendar reminder editor: no requests before explicit interaction, no retries.
import {projectCalendarReminders} from './calendar-reminders.mjs?v=20261228-1';
export function createReminderEditor({provider,event,en=false,isActive=()=>true,capabilities,save,onSaved=()=>{},departureRoute=null}){
 const tr=(hu,english)=>en?english:hu,google=provider==='gmail';
 const make=(tag,label='',klass='')=>{const el=document.createElement(tag);el.textContent=label;if(klass)el.className=klass;return el};
 const btn=(label,fn)=>{const b=make('button',label,'co-mail-action');b.type='button';b.onclick=fn;return b};
 const wrap=make('div','','co-reminder-editor');
 const status=make('p','','co-caption');status.setAttribute('role','status');
 const expected=projectCalendarReminders(event.reminders);
 if(!expected||!['gmail','outlook','m365'].includes(provider)||Date.parse(event.start)<=Date.now())return wrap;
 let mode=google&&expected.source==='default'?'default':'custom',items=expected.items.map(x=>({...x})),busy=false;
 let editor=null,departureMode=false;
 const departure=btn(tr('Indulási emlékeztető előkészítése','Prepare departure reminder'),()=>openEditor(true));
 const open=btn(tr('Emlékeztetők szerkesztése','Edit reminders'),()=>openEditor(false));
 async function openEditor(forDeparture){
  if(!isActive()||busy)return;
  let draft=null;
  if(forDeparture){
   const minutes=departureReminderMinutes(departureRoute);
   draft=departureReminderDraft(provider,expected,minutes);
   if(!draft||draft.status!=='ready'){
    status.textContent=draft?.status==='exists'?tr('Ez az indulási emlékeztető már be van állítva.','This departure reminder already exists.'):draft?.status==='full'?tr('Nincs szabad emlékeztetőhely. A meglévőt nem írjuk felül.','No free reminder slot. Existing reminders will not be overwritten.'):tr('Az útvonal már nem aktuális. Tervezz újra.','Route expired. Plan again.');return;
   }
  }
  busy=true;open.disabled=true;departure.disabled=true;status.textContent=tr('Jogosultság ellenőrzése…','Checking access…');
  try{
   const allowed=await capabilities();
   if(!isActive())return;
   if(!allowed){status.textContent=tr('Az írási jogosultság nem aktív. Az emlékeztető csak megtekinthető.','Write access is not enabled. Reminders are read-only.');return}
   departureMode=forDeparture;
   if(draft){mode='custom';items=draft.items}
   open.hidden=true;departure.hidden=true;render();
  }catch{if(isActive())status.textContent=tr('A szerkesztés jelenleg nem elérhető.','Editing is currently unavailable.')}
  finally{busy=false;open.disabled=false;departure.disabled=false}
 }
 wrap.append(open);if(departureRoute)wrap.append(departure);wrap.append(status);
 function render(){
  editor?.remove();editor=make('div','','co-reminder-form');
  status.textContent='';
  const reset=()=>{editor.remove();editor=null;open.hidden=false;departure.hidden=false;departureMode=false;status.textContent='';mode=google&&expected.source==='default'?'default':'custom';items=expected.items.map(x=>({...x}))};
  if(departureMode)editor.append(make('p',tr('Menetrendi indulásból számított, egyszeri szolgáltatói emlékeztető. Nem követi automatikusan a forgalmat.','One-time provider reminder calculated from the timetable. Does not automatically follow traffic.'),
   'co-caption'));
  if(departureMode&&google&&expected.source==='default')editor.append(make('p',tr('Az alapértelmezett emlékeztetők másolatát megtartjuk, de az esemény egyéni beállításra vált.','Existing defaults are copied; this event switches to custom reminders.'),'co-caption'));
  if(google){
   const label=make('label',tr('Naptár alapértelmezése','Use calendar defaults'),'co-calendar-field');
   const cb=make('input');cb.type='checkbox';cb.checked=mode==='default';
   cb.onchange=()=>{mode=cb.checked?'default':'custom';render()};
   label.append(cb);editor.append(label);
  }
  if(mode==='custom'){
   items.forEach((item,index)=>{
    const row=make('div','','co-reminder-row');
    const select=make('select');select.setAttribute('aria-label',tr('Értesítési mód','Reminder method'));
    for(const [method,label] of google?[['popup',tr('Értesítés','Notification')],['email','E-mail']]:[['notification',tr('Értesítés','Notification')]]){
     const option=make('option',label);option.value=method;select.append(option);
    }
    select.value=item.method;select.onchange=()=>{item.method=select.value;confirm.checked=false;submit.disabled=true};
    const minutes=make('input');minutes.type='number';minutes.min='0';minutes.max=google?'40320':'2147483647';minutes.step='1';minutes.value=String(item.minutes);minutes.required=true;minutes.setAttribute('aria-label',tr('Perccel előtte','Minutes before'));
    minutes.oninput=()=>{item.minutes=minutes.value===''?NaN:Number(minutes.value);confirm.checked=false;submit.disabled=true};
    const remove=btn(tr('Törlés','Remove'),()=>{items.splice(index,1);render()});
    row.append(select,minutes,make('span',tr('perc','min')),remove);editor.append(row);
   });
   if(items.length<(google?5:1))editor.append(btn(tr('+ Emlékeztető','+ Reminder'),()=>{items.push({method:google?'popup':'notification',minutes:15});render()}));
   if(!items.length)editor.append(make('p',tr('Mentéskor az esemény emlékeztetői kikapcsolnak.','Saving disables reminders for this event.'),'co-caption'));
  }
  const confirmLabel=make('label',tr('Jóváhagyom az eredeti naptári emlékeztetők módosítását.','I approve changing the original calendar reminders.'),'co-calendar-field');
  const confirm=make('input');confirm.type='checkbox';confirmLabel.append(confirm);
  const submit=btn(tr('Mentés a naptárba','Save to calendar'),async()=>{
   if(!isActive()||busy||!confirm.checked)return;
   if(departureMode&&departureReminderMinutes(departureRoute)===null){status.textContent=tr('Az útvonal már nem aktuális. Tervezz újra.','Route expired. Plan again.');return}
   const outgoing=mode==='default'?[]:items.map(x=>({...x}));
   if(outgoing.some(x=>!Number.isInteger(x.minutes)||x.minutes<0||x.minutes>(google?40320:2147483647))||new Set(outgoing.map(x=>x.method+':'+x.minutes)).size!==outgoing.length){status.textContent=tr('Ellenőrizd a perceket és az ismétlődő beállításokat.','Check minutes and duplicate settings.');return}
   busy=true;for(const el of editor.querySelectorAll('button,input,select'))el.disabled=true;
   status.textContent=tr('Mentés…','Saving…');
   let accepted=false;
   try{accepted=await save({eventId:event.id,eventStart:event.start,confirmed:true,mode,items:outgoing,expected})===true}
   catch(e){
    if(isActive()){
     const code=e?.message;
     status.textContent=['calendar_event_changed','calendar_write_outcome_unknown','session_changed','request_failed'].includes(code)?tr('Frissítsd az eseményt a naptárból. A mentést nem ismételjük meg automatikusan.','Refresh the event from the calendar. No automatic retry.'):code==='calendar_event_not_editable'?tr('Ez az eseménytípus jelenleg nem szerkeszthető.','This event type is not currently editable.'):tr('A mentés nem sikerült. Ellenőrizd a jogosultságot és frissítsd a naptárat.','Save failed. Check access and refresh the calendar.');
     editor.replaceChildren(btn(tr('Naptár frissítése','Refresh calendar'),onSaved));
    }
   }finally{busy=false}
   if(accepted&&isActive()){status.textContent=tr('A szolgáltató visszaigazolta a mentést.','Provider confirmed the save.');editor.replaceChildren(btn(tr('Naptár frissítése','Refresh calendar'),onSaved))}
  });
  submit.classList.add('co-mail-action-primary');submit.disabled=true;
  confirm.onchange=()=>{submit.disabled=!confirm.checked};
  editor.append(confirmLabel,submit,btn(tr('Mégse','Cancel'),reset));wrap.insertBefore(editor,status);
 }
 return wrap;
}
