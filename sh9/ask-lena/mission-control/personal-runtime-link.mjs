// Public Mission Control: optional navigation only, no hosted inference or secret storage.
export function privateRuntimeUrl(raw){
 try{
  const u=new URL(raw);
  if(u.username||u.password||u.search||u.hash||u.pathname!=='/'||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))return null;
  return u.origin+'/'
 }catch{return null}
}
function mount(){
 if(document.querySelector('meta[name="sho-mc-personal"]'))return;
 const settings=document.getElementById('settingsview-view'),home=document.querySelector('#home-view .mission-card');
 if(!settings||!home)return;
 const key='sho-mc-personal-runtime-url';
 let saved=null;try{saved=privateRuntimeUrl(localStorage.getItem(key))}catch{}
 const def='http://127.0.0.1:8792/',make=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n};
 const card=make('section');card.className='card fields';
 const title=make('h2','Személyes Oracle runtime');
 const note=make('p','Privát, tulajdonosi Mission Control. A PC-n aktív SSH-kapcsolat szükséges; mobilhoz privát HTTPS-cím kell. A link nem ad át ChatGPT-jogosultságot.');
 note.className='empty-note';
 const label=make('label','Privát runtime címe'),input=make('input');input.type='url';input.value=saved??def;input.autocomplete='off';input.spellcheck=false;label.append(input);
 const save=make('button','Cím mentése');save.type='button';
 const status=make('output');status.setAttribute('role','status');
 const open=make('a','Személyes runtime megnyitása');open.className='accent-button';open.href=saved??def;open.target='_blank';open.rel='noopener noreferrer';open.referrerPolicy='no-referrer';
 const homeLink=open.cloneNode(true);homeLink.style.cssText='display:block;margin-top:12px';
 save.addEventListener('click',()=>{const u=privateRuntimeUrl(input.value);if(!u){status.textContent='Érvénytelen cím: privát HTTPS vagy loopback HTTP, token és URL-paraméter nélkül.';return}try{localStorage.setItem(key,u);open.href=u;homeLink.href=u;status.textContent='Cím mentve.'}catch{status.textContent='A helyi mentés nem elérhető.'}});
 card.append(title,note,label,save,status,open);settings.append(card);home.append(homeLink);
 const lang=document.getElementById('language');const sync=()=>{const en=lang?.value==='en';title.textContent=en?'Personal Oracle runtime':'Személyes Oracle runtime';open.textContent=homeLink.textContent=en?'Open personal runtime':'Személyes runtime megnyitása';note.textContent=en?'Private owner Mission Control. An active SSH connection is required on PC; mobile requires a private HTTPS address. No ChatGPT authorization is transferred.':'Privát, tulajdonosi Mission Control. A PC-n aktív SSH-kapcsolat szükséges; mobilhoz privát HTTPS-cím kell. A link nem ad át ChatGPT-jogosultságot.';label.firstChild.textContent=en?'Private runtime address':'Privát runtime címe';save.textContent=en?'Save address':'Cím mentése';};lang?.addEventListener('change',sync);sync();
}
if(typeof document!=='undefined')mount();
