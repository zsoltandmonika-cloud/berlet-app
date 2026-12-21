// Navigation only. No hosted API or provider credentials. The address stays on this device.
export function privateRuntimeUrl(raw){
 try{
  const u=new URL(raw);
  if(u.username||u.password||u.search||u.hash||u.pathname!=='/')return null;
  const local=u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&u.port==='8792';
  const privateHttps=u.protocol==='https:'&&u.port===''&&/^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(u.hostname);
  return local||privateHttps?u.origin+'/':null
 }catch{return null}
}
function mount(){
 if(document.querySelector('meta[name="sho-mc-personal"]'))return;
 const settings=document.getElementById('settingsview-view'),home=document.querySelector('#home-view .mission-card'),lang=document.getElementById('language');
 if(!settings||!home)return;
 const key='sho-mc-personal-runtime-url',def='http://127.0.0.1:8792/';
 const tr=(hu,en)=>lang?.value==='en'?en:hu;
 const make=(tag,txt,id)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(id)n.id=id;return n};
 let saved=null;try{saved=privateRuntimeUrl(localStorage.getItem(key))}catch{}
 const card=make('section',undefined,'mc-personal-settings');card.className='card fields';
 const title=make('h2'),note=make('p');note.className='empty-note';
 const label=make('label'),caption=make('span'),input=make('input',undefined,'mc-personal-url');input.type='url';input.value=saved??'';input.placeholder='https://sho-gateway.example.ts.net/';input.autocomplete='off';input.spellcheck=false;label.append(caption,input);
 const save=make('button',undefined,'mc-personal-save');save.type='button';
 const status=make('output',undefined,'mc-personal-message');status.setAttribute('role','status');
 const open=make('a',undefined,'mc-personal-open-settings'),homeLink=make('a',undefined,'mc-personal-open');
 for(const a of [open,homeLink]){a.className='accent-button';a.href=saved??def;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer'}
 homeLink.style.cssText='display:block;margin-top:12px';
 save.addEventListener('click',()=>{const u=privateRuntimeUrl(input.value.trim());if(!u){status.textContent=tr('Csak saját Tailscale HTTPS-cím vagy 8792-es helyi SSH-cím adható meg, token nélkül.','Enter your Tailscale HTTPS or local SSH port 8792 address, without tokens.');return}try{localStorage.setItem(key,u);saved=u;open.href=u;homeLink.href=u;status.textContent=tr('Cím mentve ezen az eszközön.','Address saved on this device.')}catch{status.textContent=tr('A helyi mentés nem elérhető.','Local storage unavailable.')}});
 const clear=make('button');clear.type='button';clear.addEventListener('click',()=>{try{localStorage.removeItem(key);saved=null;input.value='';open.href=def;homeLink.href=def;status.textContent=tr('Cím törölve.','Address cleared.')}catch{}});
 card.append(title,note,label,save,clear,status,open);settings.append(card);home.append(homeLink);
 const sync=()=>{title.textContent=tr('Személyes Oracle motor','Personal Oracle runtime');open.textContent=homeLink.textContent=tr('Élő Mission Control megnyitása','Open live Mission Control');caption.textContent=tr('Privát HTTPS-cím','Private HTTPS address');save.textContent=tr('Cím mentése','Save address');clear.textContent=tr('Cím törlése','Clear address');note.textContent=tr('Mobil: add meg a saját Tailscale Serve HTTPS-címedet. PC: a korábbi SSH launcherrel helyben is megnyitható. A link nem ad át fiókjogosultságot.','Mobile: enter your own Tailscale Serve HTTPS address. PC: the existing SSH launcher also works locally. This link does not transfer account authorization.');};lang?.addEventListener('change',sync);sync();
 for(const a of [open,homeLink])a.addEventListener('click',e=>{if(!saved&&navigator.maxTouchPoints>0){e.preventDefault();document.querySelector('.global-nav [data-view="settingsview"]')?.click();input.focus();status.textContent=tr('Először add meg a privát mobilos címet.','Set the private mobile address first.')}});
}
if(typeof document!=='undefined')mount();
