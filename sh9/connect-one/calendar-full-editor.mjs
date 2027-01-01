// Draft-only Calendar editor. Pure data until an explicitly confirmed save.
// The first UI integration supports single events on primary calendars only.
import {quickCalendarDraft,endForDuration,calendarDraftInterval,shiftCalendarDate,QUICK_DURATIONS,DEFAULT_ZONE} from './calendar-edit-time.mjs';
import {recipientAddress,addSelectedRecipients,recipientSuggestions,participantGroups} from './recipient-intelligence.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
const eventId=x=>typeof x==='string'&&/^[A-Za-z0-9_+=-]{1,512}$/.test(x);
const text=(x,max)=>typeof x==='string'&&x.length<=max;
export function calendarEditorPayload({provider,original=null,values,requestId,confirmed,notifyGuests}){
 if(!['gmail','outlook','m365'].includes(provider)||confirmed!==true||typeof notifyGuests!=='boolean'||!values||!text(values.title,240)||!values.title.trim()||!text(values.location,500)||!text(values.description,12000)||!Array.isArray(values.attendees)||values.attendees.length>50)throw Error('invalid_calendar_edit_action');
 const attendees=values.attendees.map(a=>{
  const email=recipientAddress(a.email);if(!email||typeof a.optional!=='boolean')throw Error('invalid_calendar_edit_action');
  return {email,optional:a.optional};
 });
 if(new Set(attendees.map(a=>a.email.toLowerCase())).size!==attendees.length)throw Error('invalid_calendar_edit_action');
 const fields={},equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(original?.organizer===false)throw Error('calendar_event_not_editable');
 if(values.recurrence!==undefined&&values.recurrence!==null){
  const r=values.recurrence;
  if(!['daily','weekly','monthly','yearly'].includes(r.frequency)||!Number.isInteger(r.interval)||r.interval<1||r.interval>30||r.count!==null&&(!Number.isInteger(r.count)||r.count<2||r.count>365))throw Error('invalid_calendar_recurrence');
  if(original&&(original.editScope!=='series'||!original.recurrenceEditable))throw Error('calendar_recurrence_unsupported');
  if(!original||!equal(r,original.recurrence))fields.recurrence=r;
 }
 if(original?.editScope==='series'&&values.recurrence===null&&original.recurrence)throw Error('calendar_recurrence_unsupported');
 for(const key of ['title','location','description']){
  if(key==='description'&&original&&original.descriptionEditable!==true){if(values.description!==(original.description??''))throw Error('calendar_event_not_editable');continue}
  if(!original||values[key]!==(original[key]??''))fields[key]=values[key];
 }
 if(values.interval!==null&&(!original||!equal(values.interval,original.interval))){
  calendarDraftInterval(values.interval);fields.interval=values.interval;
  if(original?.editScope==='series'){if(!original.recurrenceEditable||!values.recurrence)throw Error('calendar_recurrence_unsupported');fields.recurrence=values.recurrence;}
 }
 if(!original&&!fields.interval||original&&!original.interval&&values.interval!==null)throw Error('calendar_event_not_editable');
 const before=(original?.attendees??[]).map(a=>({email:a.email,optional:a.optional}));
 if(!original||!equal(attendees,before))fields.attendees=attendees;
 if(values.reminders!==null&&values.reminders!==undefined)fields.reminders=values.reminders;
 if((attendees.length||before.length)&&!notifyGuests)throw Error('calendar_guest_confirmation_required');
 if(original){
  if(!eventId(original.eventId)||typeof original.revision!=='string')throw Error('invalid_calendar_edit_action');
  if(!Object.keys(fields).length)return null;
  return {action:'edit',eventId:original.eventId,expectedRevision:original.revision,scope:original.editScope??'event',confirmed:true,notifyGuests,fields};
 }
 return {action:'create',requestId,confirmed:true,notifyGuests,fields};
}
export function createCalendarEditor({provider,accountLabel,selectedDate,original=null,en=false,secondary=false,onSave,onCancel,onRemove,onOpenSeries=null,attachmentPanel=null,loadPlaces=null,isActive=()=>true,historyScope=null,loadHistory=null,historyAutoLoad=true,onClearHistory=()=>{},onEnableHistory=()=>{},doc=document,requestId=globalThis.crypto?.randomUUID?.(),now=Date.now()}){
 const tr=(hu,english)=>en?english:hu;
 const make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('section','','co-panel co-full-calendar-editor'),form=make('form','','co-compose-fields');
 root.append(make('h2',original?tr('Esemény szerkesztése','Edit event'):tr('Új esemény','New event')),make('p',accountLabel+' · '+(secondary?tr('Másodlagos naptár','Secondary calendar'):tr('Elsődleges naptár','Primary calendar')),'co-caption'));
 if(original?.editScope==='occurrence')root.append(make('p',tr('Csak ez az alkalom szerkeszthető itt.','This editor changes only this occurrence.'),'co-caption'));
 if(original?.editScope==='series')root.append(make('p',tr('A teljes sorozat szerkesztése.','Editing the entire series.'),'co-caption'));
 let busy=false,uncertain=false,dirty=false;
 const buttons=[],inputs=[],fields={};
 const status=make('p','','co-caption');status.setAttribute('role','status');
 const button=(label,fn)=>{const b=make('button',label,'co-tool');b.type='button';b.onclick=fn;buttons.push(b);return b};
 const row=(parent,key,label,tag='input',type='text',value='')=>{
  const wrap=make('label',label,'co-compose-label'),i=make(tag);
  if(tag==='input')i.type=type;if(tag==='textarea')i.rows=4;
  i.value=value;wrap.append(i);parent.append(wrap);inputs.push(i);fields[key]=i;return i;
 };
 if(original?.editScope==='occurrence'&&typeof onOpenSeries==='function'&&eventId(original.seriesId))root.append(button(tr('Teljes sorozat megnyitása','Open entire series'),()=>{if(busy)return;if(dirty&&!globalThis.confirm?.(tr('Elveted a nem mentett módosításokat?','Discard unsaved changes?')))return;onOpenSeries(original.seriesId)}));
 const title=row(form,'title',tr('Cím','Title'),'input','text',original?.title??'');title.maxLength=240;title.required=true;
 const interval=original?original.interval?clone(original.interval):null:quickCalendarDraft({now,selectedDate});
 const timePanel=make('section','','co-editor-time');
 const zone=interval?.zone??DEFAULT_ZONE;
 let timeChanged=!original,choiceStart=interval?.startChoice,choiceEnd=interval?.endChoice,selectedDuration=60;
 if(interval){
  const shortcuts=make('div','','co-toolbar');
  for(const [label,day] of [[tr('Ma','Today'),quickCalendarDraft({now,zone}).today],[tr('Holnap','Tomorrow'),shiftCalendarDate(quickCalendarDraft({now,zone}).today,1)]]){
   shortcuts.append(button(label,()=>{fields.startDate.value=day;changeStart()}));
  }
  timePanel.append(shortcuts);
  const a=row(timePanel,'startDate',tr('Kezdő dátum','Start date'),'input','date',interval.startDate);
  const b=row(timePanel,'startTime',tr('Kezdés','Start time'),'input','time',interval.startTime??'09:00');b.step=60;
  const c=row(timePanel,'endDate',tr('Befejező dátum','End date'),'input','date',interval.endDate);
  const d=row(timePanel,'endTime',tr('Befejezés','End time'),'input','time',interval.endTime??'10:00');d.step=60;
  const all=make('input');all.type='checkbox';all.checked=interval.allDay;inputs.push(all);fields.allDay=all;
  const allLabel=make('label',tr(' Egész napos',' All-day'),'co-compose-confirm');allLabel.prepend(all);timePanel.prepend(allLabel);
  const dur=make('div','','co-toolbar co-editor-durations');for(const minutes of QUICK_DURATIONS)dur.append(button(minutes+' '+tr('perc','min'),()=>{selectedDuration=minutes;changeStart()}));
  timePanel.append(make('p',tr('Időzóna: ','Time zone: ')+zone,'co-caption'),dur);
  const ambiguity=make('div','','co-toolbar');ambiguity.hidden=true;
  const choice=(which,value)=>{if(which==='start')choiceStart=value;else choiceEnd=value;timeChanged=true;markDirty();ambiguity.hidden=true};
  for(const [which,hu,eng] of [['start','Kezdés','Start'],['end','Befejezés','End']]){
   ambiguity.append(button(tr(hu+' · korábbi',eng+' · earlier'),()=>choice(which,'earlier')),button(tr(hu+' · későbbi',eng+' · later'),()=>choice(which,'later')));
  }
  timePanel.append(ambiguity);
  const refreshAll=()=>{b.parentElement.hidden=all.checked;d.parentElement.hidden=all.checked;dur.hidden=all.checked};
  function changeStart(){
   timeChanged=true;choiceStart=undefined;choiceEnd=undefined;markDirty();
   try{
    if(all.checked){c.value=shiftCalendarDate(a.value,1);return}
    const result=endForDuration({date:a.value,time:b.value,zone,minutes:selectedDuration});
    c.value=result.date;d.value=result.time;choiceEnd=result.choice;ambiguity.hidden=true;
   }catch(e){if(e.message==='calendar_dst_ambiguous')ambiguity.hidden=false;status.textContent=tr('Ellenőrizd a kiválasztott időpontot.','Check the selected time.')}
  }
  try{const x=calendarDraftInterval(interval);if(!x.allDay)selectedDuration=Math.round((Date.parse(x.end)-Date.parse(x.start))/60000)}catch{}
  a.onchange=b.onchange=changeStart;
  c.onchange=d.onchange=()=>{timeChanged=true;choiceEnd=undefined;markDirty()};
  all.onchange=()=>{refreshAll();changeStart()};
  refreshAll();
 }else timePanel.append(make('p',tr('Ennek az eseménynek az időzónája nem szerkeszthető biztonságosan. A meglévő időpont változatlan marad.','This event time zone cannot be safely edited. Its original time stays unchanged.'),'co-caption'));
 form.append(timePanel);
 let recurrenceValue=undefined;
 if(!original||original.editScope==='series'&&original.recurrenceEditable){
  const repeat=make('section','','co-editor-repeat');
  const frequency=row(repeat,'repeat',tr('Ismétlődés','Repeat'),'select','text','');
  for(const [value,caption] of [...(original?[]:[['none',tr('Nem ismétlődik','Does not repeat')]]),['daily',tr('Naponta','Daily')],['weekly',tr('Hetente','Weekly')],['monthly',tr('Havonta','Monthly')],['yearly',tr('Évente','Yearly')]]){
   const o=make('option',caption);o.value=value;frequency.append(o);
  }
  frequency.value=original?.recurrence?.frequency??'none';
  const every=row(repeat,'repeatEvery',tr('Ismétlés gyakorisága (1–30)','Repeat every (1–30)'),'input','number',String(original?.recurrence?.interval??1));every.min='1';every.max='30';every.step='1';
  const count=row(repeat,'repeatCount',tr('Alkalmak száma (üres = nincs vége)','Occurrences (blank = no end)'),'input','number',original?.recurrence?.count===null?'':String(original?.recurrence?.count??''));count.min='2';count.max='365';count.step='1';
  const show=()=>{const enabled=frequency.value!=='none';every.parentElement.hidden=!enabled;count.parentElement.hidden=!enabled};frequency.onchange=show;show();
  recurrenceValue=()=>frequency.value==='none'?null:{frequency:frequency.value,interval:Number(every.value),count:count.value===''?null:Number(count.value)};
  form.append(repeat);
 }else if(original?.editScope==='series')form.append(make('p',tr('Az összetett ismétlődési szabály változatlan marad.','The complex recurrence rule remains unchanged.'),'co-caption'));
 const location=row(form,'location',tr('Helyszín','Location'),'input','text',original?.location??'');location.maxLength=500;
 if(typeof loadPlaces==='function'){
  const places=make('div','','co-recipient-suggestions');let loading=false;
  form.append(button(tr('Mentett Family Guard helyszínek','Saved Family Guard places'),async()=>{
   if(loading||busy||uncertain||!isActive())return;loading=true;places.replaceChildren(make('p',tr('Betöltés…','Loading…'),'co-caption'));
   try{const items=await loadPlaces();if(!isActive())return;places.replaceChildren();for(const item of items){places.append(button((item.label?item.label+' · ':'')+item.address,()=>{location.value=item.address;markDirty();places.replaceChildren()}))}if(!items.length)places.append(make('p',tr('Nincs mentett helyszín.','No saved places.'),'co-caption'))}
   catch{if(isActive())places.replaceChildren(make('p',tr('A helyszínek nem érhetők el.','Saved places unavailable.'),'co-caption'))}finally{loading=false}
  }),places);
 }
 const more=make('details','','co-editor-more');more.open=Boolean(original);
 more.append(make('summary',tr('További beállítások · résztvevők, leírás, emlékeztető','More options · participants, description, reminder')));
 const desc=row(more,'description',tr('Leírás','Description'),'textarea','text',original?.description??'');desc.maxLength=12000;if(original&&!original.descriptionEditable)desc.readOnly=true;
 let people=(original?.attendees??[]).map(x=>({...x}));
 const personList=make('div','','co-editor-people');
 const personInput=row(more,'person',tr('Résztvevő neve vagy e-mail-címe','Participant name or email'),'input','text','');
 personInput.autocomplete='off';personInput.maxLength=254;
 const optional=make('input');optional.type='checkbox';inputs.push(optional);
 const optionalLabel=make('label',tr(' Opcionális',' Optional'),'co-compose-confirm');optionalLabel.prepend(optional);
 const historyPanel=make('section','','co-recipient-history'),historyStatus=make('p','','co-caption'),historyList=make('div','','co-recipient-suggestions');
 historyStatus.setAttribute('role','status');
 let history=null,historyState='idle',historyEnabled=historyAutoLoad===true,historyAbort=null,historyVersion=0;
 const sourceAccount=historyScope?.accounts?.[0];
 function historyBound(){
  return {profile:historyScope.profile,ownerId:historyScope.ownerId,sessionId:historyScope.sessionId,provider:sourceAccount.provider,connectionId:sourceAccount.connectionId,source:'history'};
 }
 function renderHistory(){
  historyList.replaceChildren();
  if(!history||!historyScope||!sourceAccount||!isActive())return;
  const bound=historyBound(),query=personInput.value.trim();
  let suggestions=[],groups=[];
  try{
   suggestions=recipientSuggestions({scope:historyScope,rows:[...history.rows.map(x=>({...x,...bound})),...(Array.isArray(history.contacts)?history.contacts.slice(0,250).map(x=>({...x,...bound,source:'contact'})):[])],query,exclude:people.map(x=>x.email),limit:8});
   if(!query)groups=participantGroups({scope:historyScope,groups:history.groups.map(x=>({...x,...bound})),limit:3}).filter(g=>g.members.some(m=>!people.some(p=>p.email.toLowerCase()===m.email.toLowerCase())));
  }catch{historyStatus.textContent=tr('Az előzmények nem érhetők el.','Recipient history is unavailable.');return}
  if(suggestions.length)historyList.append(make('p',query?tr('Címzettjavaslatok','Suggestions'):tr('Legutóbbi résztvevők','Recent participants'),'co-caption'));
  function choose(members){
   if(busy||uncertain||!isActive())return;
   try{
    const selected=addSelectedRecipients(people,members),old=new Map(people.map(x=>[x.email.toLowerCase(),x]));
    people=selected.map(x=>old.get(x.email.toLowerCase())??{email:x.email,optional:optional.checked});
    personInput.value='';markDirty();drawPeople();renderHistory();
   }catch{historyStatus.textContent=tr('Túl sok résztvevő.','Too many participants.')}
  }
  for(const s of suggestions){
   const b=button((s.name?s.name+' · ':'')+s.email,()=>choose([s]));b.classList.add('co-recipient-suggestion');b.dataset.recipientEmail=s.email;historyList.append(b);
  }
  if(groups.length)historyList.append(make('p',tr('Korábbi csoportok','Recent groups'),'co-caption'));
  for(const g of groups){
   const b=button(g.members.map(m=>m.name||m.email).join(', '),()=>choose(g.members));b.classList.add('co-recipient-group');b.title=g.members.map(m=>m.email).join('; ');historyList.append(b);
  }
 }
 async function fetchHistory(){
  if(!historyEnabled||typeof loadHistory!=='function'||!historyScope||!sourceAccount||historyState==='loading'||historyState==='loaded'||!isActive())return;
  const generation=++historyVersion;historyAbort?.abort();historyAbort=new AbortController();historyState='loading';
  historyStatus.textContent=tr('Korábbi résztvevők betöltése…','Loading recent participants…');
  try{
   const data=await loadHistory({signal:historyAbort.signal});
   if(generation!==historyVersion||!isActive())return;
   if(!data||!Array.isArray(data.rows)||!Array.isArray(data.groups)||typeof data.complete!=='boolean')throw Error('invalid_recipient_history');
   history=data;historyState='loaded';historyStatus.textContent=data.complete?tr('Korábbi meghívások · 90 nap','Past invitations · 90 days'):tr('Korábbi meghívások · részleges, legfeljebb 250 esemény','Past invitations · partial, up to 250 events');if(data.contactsState==='consent')historyStatus.textContent+=tr(' · Címjegyzékhez külön fiókengedély szükséges.',' · Address book requires separate account consent.');else if(['ready','partial'].includes(data.contactsState))historyStatus.textContent+=tr(' · Címjegyzék',' · Address book');
   renderHistory();
  }catch{
   if(generation!==historyVersion||!isActive())return;
   historyState='failed';historyStatus.textContent=tr('Az előzmények nem érhetők el. A kézi címbevitel működik.','History unavailable. Manual address entry remains available.');
  }
 }
 if(!secondary&&typeof loadHistory==='function'&&historyScope&&sourceAccount){
  const tools=make('div','','co-toolbar');
  tools.append(button(tr('Korábbi résztvevők','Recent participants'),()=>{
   historyEnabled=true;onEnableHistory();if(historyState==='failed')historyState='idle';void fetchHistory();
  }),button(tr('Javaslatok törlése','Clear suggestions'),()=>{
   historyVersion++;historyAbort?.abort();history=null;historyState='idle';historyEnabled=false;onClearHistory();historyList.replaceChildren();
   historyStatus.textContent=tr('Javaslatok törölve ebben a munkamenetben. A naptári események változatlanok.','Suggestions cleared for this session. Calendar events are unchanged.');
  }));
  historyPanel.append(tools,historyStatus,historyList);
  personInput.onfocus=()=>{if(historyState==='idle')void fetchHistory()};
  personInput.oninput=()=>{if(historyState==='idle')void fetchHistory();renderHistory()};
  // All pending responses are ignored when the editor or profile is no longer active.
 }
 function drawPeople(){
  personList.replaceChildren();
  people.forEach((person,index)=>{
   const item=make('div','','co-toolbar co-editor-person');
   item.append(make('span',person.email+(person.optional?' · '+tr('opcionális','optional'):'')+(person.status?' · '+person.status:'')));
   if(!person.self&&!person.organizer)item.append(button(tr('Eltávolítás','Remove'),()=>{people=people.filter((_,i)=>i!==index);markDirty();drawPeople();renderHistory()}));
   personList.append(item);
  });
 }
 const addPerson=button(tr('+ Résztvevő hozzáadása','+ Add participant'),()=>{
  const email=recipientAddress(personInput.value);
  if(!email){status.textContent=tr('Érvényes e-mail-cím szükséges.','Enter a valid email address.');return}
  if(people.some(x=>x.email.toLowerCase()===email.toLowerCase())){status.textContent=tr('Ez a címzett már szerepel.','This recipient is already included.');return}
  try{const selected=addSelectedRecipients(people,[{email}]);if(selected.length>people.length)people.push({email,optional:optional.checked});personInput.value='';markDirty();drawPeople();renderHistory()}catch{status.textContent=tr('Túl sok résztvevő.','Too many participants.')}
 });
 if(secondary){personInput.parentElement.hidden=true;more.append(make('p',tr('Résztvevők és meghívók kezelése ebben a naptárban még nem támogatott.','Attendee and invitation editing is not supported in this calendar.'),'co-caption'))}else more.append(optionalLabel,historyPanel,addPerson,personList);drawPeople();
 const reminder=row(more,'reminder',tr('Gyors emlékeztető','Quick reminder'),'select','text','');
 for(const [v,label] of [['keep',tr('Változatlan / szolgáltatói alapértelmezés','Unchanged / provider default')],['none',tr('Nincs','None')],...([0,5,10,15,30,60,1440].map(n=>[String(n),n===0?tr('Kezdéskor','At start'):n+' '+tr('perccel előtte','min before')]))]){
  const option=make('option',label);option.value=v;reminder.append(option);
 }reminder.value='keep';
 form.append(more);
 if(attachmentPanel)root.append(attachmentPanel);
 const confirmed=make('input');confirmed.type='checkbox';
 const confirmation=make('label',tr(' Ellenőriztem az adatokat és a meghívottakat. A mentés meghívót vagy módosítási értesítést küldhet.',' I reviewed the details and attendees. Saving may send invitations or updates.'),'co-compose-confirm');confirmation.prepend(confirmed);
 const controls=make('div','','co-toolbar'),save=make('button',tr('Mentés','Save'),'co-tool'),cancel=button(tr('Mégse','Cancel'),()=>{
  if(busy)return;if(dirty&&!globalThis.confirm?.(tr('Elveted a nem mentett módosításokat?','Discard unsaved changes?')))return;historyVersion++;historyAbort?.abort();onCancel();
 });
 save.type='submit';save.disabled=true;
 const update=()=>{save.disabled=busy||uncertain||!confirmed.checked;confirmed.disabled=busy||uncertain;for(const i of inputs)i.disabled=busy||uncertain;for(const b of buttons)b.disabled=busy||uncertain;cancel.disabled=busy};
 function markDirty(){dirty=true;confirmed.checked=false;update()}
 form.oninput=e=>{if(e.target!==confirmed)markDirty()};
 confirmed.onchange=update;
 function currentInterval(){
  if(!interval)return null;
  if(!timeChanged&&original)return clone(original.interval);
  const allDay=fields.allDay.checked;
  return {startDate:fields.startDate.value,endDate:fields.endDate.value,zone,allDay,...(!allDay?{startTime:fields.startTime.value,endTime:fields.endTime.value,...(choiceStart?{startChoice:choiceStart}:{}),...(choiceEnd?{endChoice:choiceEnd}:{})}:{})};
 }
 async function submit(action){
  if(!isActive()||busy||uncertain)return;
  busy=true;update();status.textContent=tr('Mentés a szolgáltatónál…','Saving to provider…');
  try{
   const result=await (action.action==='remove'?onRemove(action):onSave(action));
   if(!isActive())return;
   if(result?.accepted!==true)throw Error('calendar_write_outcome_unknown');
   dirty=false;uncertain=true;status.textContent=tr('Mentve.','Saved.');
  }catch(e){
   if(!isActive())return;
   const code=e?.message;
   uncertain=['calendar_write_outcome_unknown','session_changed','calendar_event_changed'].includes(code);
   status.textContent=uncertain?tr('Az esemény állapota megváltozott vagy a mentés eredménye bizonytalan. Frissítsd a naptárt, ne ismételd meg a mentést.','Event changed or save result is uncertain. Refresh the calendar; do not retry.'):['calendar_write_disabled','calendar_write_consent_required','provider_permission_denied'].includes(code)?tr('Ebbe a naptárba nem sikerült menteni. A beírt adatok megmaradtak.','Could not save to this calendar. Your entries are unchanged.'):tr('A művelet nem sikerült. Ellenőrizd az adatokat.','Action failed. Check the entries.');
   confirmed.checked=false;
  }finally{busy=false;update()}
 }
 form.onsubmit=e=>{
  e.preventDefault();if(!confirmed.checked||busy||uncertain)return;
  if(personInput.value.trim()){status.textContent=tr('Add hozzá vagy töröld a még nem kiválasztott résztvevőt.','Add or clear the unselected participant.');return}
  try{
   const selected=reminder.value;
   const reminders=selected==='keep'?null:{mode:'custom',items:selected==='none'?[]:[{method:provider==='gmail'?'popup':'notification',minutes:Number(selected)}]};
   const action=calendarEditorPayload({provider,original,requestId,confirmed:true,notifyGuests:people.length>0||(original?.attendees?.length??0)>0,values:{title:title.value,description:desc.value,location:location.value,interval:currentInterval(),attendees:people,reminders,...(typeof recurrenceValue==='function'?{recurrence:recurrenceValue()}: {})}});
   if(action)void submit(action);else onCancel();
  }catch(e){status.textContent=['calendar_dst_ambiguous','calendar_dst_gap'].includes(e?.message)?tr('Az óraátállítás miatt válassz érvényes, egyértelmű időpontot.','Choose a valid, unambiguous time because of daylight saving.'):tr('Ellenőrizd a címet, időpontot és résztvevőket.','Check title, time and participants.');}
 };
 controls.append(save,cancel);
 if(original&&typeof onRemove==='function'){
  const remove=button(tr('Esemény törlése','Remove event'),()=>{
   const guests=(original.attendees?.length??0)>0;
   if(!globalThis.confirm?.((original.editScope==='series'?tr('A TELJES eseménysorozatot törlöd?','Remove the ENTIRE series?'):original.editScope==='occurrence'?tr('Csak ezt az alkalmat törlöd?','Remove only this occurrence?'):tr('Törlöd ezt az eseményt?','Remove this event?'))+'\n'+original.title+'\n'+accountLabel+(guests?'\n'+tr('A meghívottak lemondási értesítést kaphatnak.','Guests may receive cancellation notices.') :'')))return;
   void submit({action:'remove',confirmed:true,notifyGuests:guests,eventId:original.eventId,expectedRevision:original.revision,scope:original.editScope??'event'});
  });remove.classList.add('co-editor-remove');controls.append(remove);
 }
 form.append(confirmation,status,controls);root.append(form);return root;
}

export function createCalendarRsvp({original,accountLabel,en=false,onSave,onCancel,onOpenSeries,isActive=()=>true,doc=document}){
 if(!original||original.organizer!==false||original.canRespond!==true||!eventId(original.eventId))throw Error('calendar_event_not_editable');
 const tr=(hu,english)=>en?english:hu,make=(tag,txt='',cls='')=>{const el=doc.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const root=make('section','','co-panel co-full-calendar-editor'),status=make('p','','co-caption'),bar=make('div','','co-toolbar');
 status.setAttribute('role','status');
 const labels={accepted:tr('Elfogadom','Accept'),tentative:tr('Talán','Tentative'),declined:tr('Elutasítom','Decline')};
 root.append(make('h2',original.title),make('p',accountLabel+' · '+tr('Meghívó','Invitation'),'co-caption'),make('p',tr('Jelenlegi válasz: ','Current response: ')+(labels[original.response]??tr('Válaszra vár','Awaiting reply'))));
 if(original.editScope==='series')root.append(make('p',tr('A válasz a teljes sorozatra vonatkozik.','Response applies to the entire series.'),'co-caption'));
 if(original.editScope==='occurrence')root.append(make('p',tr('A válasz csak erre az alkalomra vonatkozik.','Response applies only to this occurrence.'),'co-caption'));
 let busy=false,uncertain=false;
 const buttons=[],button=(label,fn)=>{const b=make('button',label,'co-tool');b.type='button';b.onclick=fn;buttons.push(b);return b};
 const update=()=>{for(const b of buttons)b.disabled=busy||uncertain;cancel.disabled=busy};
 for(const [response,label] of Object.entries(labels)){
  bar.append(button(label,async()=>{
   if(!isActive()||busy||uncertain||!globalThis.confirm?.(label+' · '+original.title+'\n'+tr('A szervező értesítést kap a válaszodról.','The organizer will be notified of your response.')))return;
   busy=true;update();
   try{
    const r=await onSave({action:'rsvp',eventId:original.eventId,expectedRevision:original.revision,scope:original.editScope,confirmed:true,response});
    if(r?.accepted!==true)throw Error('calendar_write_outcome_unknown');
    uncertain=true;status.textContent=tr('A szolgáltató befogadta a választ.','The provider accepted the response.');
   }catch(e){uncertain=['calendar_event_changed','calendar_write_outcome_unknown','session_changed'].includes(e?.message);status.textContent=uncertain?tr('Frissítsd a naptárt a következő próbálkozás előtt.','Refresh the calendar before trying again.'):tr('A válasz nem sikerült.','Could not submit response.')}
   finally{busy=false;update()}
  }));
 }
 if(original.editScope==='occurrence'&&typeof onOpenSeries==='function'&&eventId(original.seriesId))bar.append(button(tr('Teljes sorozat megnyitása','Open entire series'),()=>onOpenSeries(original.seriesId)));
 const cancel=button(tr('Vissza','Back'),onCancel);bar.append(cancel);
 root.append(bar,status);return root;
}
