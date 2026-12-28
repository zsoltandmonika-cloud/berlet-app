// Fixed departure activation. Explicit opt-in; no permission request or device enrollment here.
export function createDepartureActivation({event,route,en=false,isActive=()=>true,request}){
 const tr=(hu,english)=>en?english:hu,make=(tag,label='',klass='')=>{const el=document.createElement(tag);el.textContent=label;if(klass)el.className=klass;return el};
 const panel=make('section','','co-calendar-label-panel');
 const status=make('p','','co-caption');status.setAttribute('role','status');
 const button=(label,fn)=>{const b=make('button',label,'co-mail-action');b.type='button';b.onclick=fn;return b};
 const check=button(tr('Indulási értesítés állapota','Departure alert status'),()=>act('status'));
 const cancel=button(tr('Indulási értesítés lemondása','Cancel departure alert'),()=>act('cancel'));cancel.hidden=true;
 const confirm=make('input');confirm.type='checkbox';
 const label=make('label',tr('Jóváhagyom az egyszeri indulási push értesítést ezen az eszközön.','I approve a one-time departure push on this device.'),'co-calendar-field');label.append(confirm);
 const sound=make('input');sound.type='checkbox';sound.checked=true;
 const soundLabel=make('label',tr('Hang bekapcsolva (Sound ON / OFF)','Sound ON / OFF'),'co-calendar-field');soundLabel.append(sound);
 let previewAudio;
 const preview=button(tr('Hangminta lejátszása','Play sound preview'),()=>{if(!sound.checked||!active())return;try{previewAudio?.pause();previewAudio=new Audio(new URL('./audio/sho_departure_hu_v1.ogg',import.meta.url));void previewAudio.play().catch(()=>{if(active())status.textContent=tr('A hangminta lejátszása nem sikerült.','Sound preview could not play.')})}catch{}});
 sound.onchange=()=>{preview.disabled=!sound.checked;if(!sound.checked)previewAudio?.pause()};
 const enroll=button(tr('Ideje indulni! · aktiválás','Time to leave! · activate'),()=>act('enroll'));
 enroll.disabled=true;confirm.onchange=()=>{enroll.disabled=!confirm.checked};
 const eventStart=Date.parse(event.start);
 const eligible=()=>route&&route.departure>Date.now()+120000&&eventStart<=Date.now()+36*3600000&&Date.now()-route.created<=600000;
 panel.append(make('h3',tr('SHO indulási értesítés','SHO departure alert')),check);
 if(eligible())panel.append(make('p',tr('Egyszeri értesítés a kiválasztott indulási időben. Nem követi a késéseket vagy forgalmat.','One-time alert at the selected departure time. Does not follow delays or traffic.'),'co-caption'),label,soundLabel,preview,enroll);
 panel.append(cancel,status);
 let busy=false;
 const active=()=>panel.isConnected&&isActive();
 function render(result){
  if(!active())return;
  cancel.hidden=result.state!=='pending';
  if(result.state!=='none'){enroll.hidden=true;label.hidden=true;soundLabel.hidden=true;preview.hidden=true;previewAudio?.pause()}
  if(!result.registered){status.textContent=tr('Előbb regisztráld és teszteld a SHO push eszközt a Notification Centerben.','First register and test this SHO push device in Notification Center.');return}
  if(result.state==='pending'){
   const when=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{timeZone:'Europe/Budapest',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(result.dueAt));
   status.textContent=tr('Aktív egyszeri értesítés: ','Active one-time alert: ')+when;
  }else if(result.state==='claimed')status.textContent=tr('A kézbesítési kísérlet rögzítve. A tényleges megérkezés nincs igazolva.','Delivery attempt recorded. Receipt on device is not confirmed.');
  else if(result.state==='cancelled')status.textContent=tr('Az értesítés lemondva. Ebben a pilotban ugyanaz az esemény nem aktiválható újra.','Alert cancelled. This event cannot be re-enrolled in this pilot.');
  else if(result.state==='expired')status.textContent=tr('Az értesítés lejárt.','The alert expired.');
  else status.textContent=tr('Nincs aktív indulási értesítés.','No active departure alert.');
 }
 async function act(action){
  if(!active()||busy||action==='enroll'&&(!confirm.checked||!eligible()))return;
  busy=true;check.disabled=true;cancel.disabled=true;enroll.disabled=true;
  status.textContent=tr('Ellenőrzés…','Checking…');
  try{
   if(!navigator.serviceWorker||window.Notification?.permission!=='granted')throw Error('device_unavailable');
   const reg=await navigator.serviceWorker.getRegistration('/berlet-app/sh9/'),sub=await reg?.pushManager?.getSubscription();
   if(!sub?.endpoint)throw Error('device_unavailable');
   if(!active())return;
   const result=await request({action,endpoint:sub.endpoint,eventId:event.id,eventStart,...(action==='enroll'?{departureAt:route.departure,confirmed:true,...(!sound.checked?{silent:true}:{})}:{})});
   render(result);
  }catch(e){if(active())status.textContent=e?.message==='device_unavailable'?tr('A SHO push eszköz nincs engedélyezve vagy regisztrálva.','SHO push device is not enabled or registered.'):e?.message==='departure_unavailable'?tr('A háttérértesítés még nincs aktiválva a szerveren.','Background alerts are not enabled on the server.'):tr('A kérés nem sikerült. Ellenőrizd az állapotot, ne ismételd automatikusan.','Request failed. Check status before trying again.')}
  finally{busy=false;check.disabled=false;cancel.disabled=false;enroll.disabled=!confirm.checked}
 }
 return panel;
}
