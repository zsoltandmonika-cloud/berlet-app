// One local configuration only. No external window, token or account credential.
export const runtimeKey='sho-mc-personal-runtime-url';
export function privateRuntimeUrl(raw){
 try{
  const u=new URL(raw);
  if(u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.protocol!=='https:'||u.port!==''||!/^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(u.hostname))return null;
  return u.origin+'/';
 }catch{return null}
}
export function readRuntime(storage){try{return privateRuntimeUrl(storage.getItem(runtimeKey))}catch{return null}}
export function mountRuntimeSetup({connectedMode=false}={}){
 const settings=document.getElementById('settingsview-view'),home=document.querySelector('#home-view .mission-card'),lang=document.getElementById('language');
 if(!settings||!home||document.getElementById('mc-personal-settings'))return;
 const tr=(hu,en)=>lang?.value==='en'?en:hu;
 const make=(tag,txt,id)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(id)n.id=id;return n};
 const card=make('section',undefined,'mc-personal-settings');card.className='card fields';
 const title=make('h2'),note=make('p');note.className='empty-note';
 const label=make('label'),caption=make('span'),input=make('input',undefined,'mc-personal-url');input.type='url';input.value=readRuntime(localStorage)??'';input.placeholder='https://sho-gateway.example.ts.net/';input.autocomplete='off';input.spellcheck=false;label.append(caption,input);
 const save=make('button',undefined,'mc-personal-save'),clear=make('button');save.type=clear.type='button';
 const status=make('output',undefined,'mc-personal-message');status.setAttribute('role','status');
 save.addEventListener('click',()=>{const u=privateRuntimeUrl(input.value.trim());if(!u){status.textContent=tr('Csak saját Tailscale HTTPS-cím adható meg, token nélkül.','Enter your own Tailscale HTTPS address, without tokens.');return}try{if(readRuntime(localStorage)!==u)localStorage.removeItem('sho-mc-auto-reconnect-v1');localStorage.setItem(runtimeKey,u);location.reload()}catch{status.textContent=tr('A helyi mentés nem elérhető.','Local storage unavailable.')}});
 clear.addEventListener('click',()=>{try{localStorage.removeItem(runtimeKey);localStorage.removeItem('sho-mc-auto-reconnect-v1');location.reload()}catch{status.textContent=tr('A helyi mentés nem elérhető.','Local storage unavailable.')}});
 card.append(title,note,label,save,clear,status);settings.prepend(card);
 let configure=null;
 if(!connectedMode){configure=make('button',undefined,'mc-personal-open');configure.type='button';configure.className='accent-button';configure.style.cssText='display:block;width:100%;margin-top:12px';configure.addEventListener('click',()=>{document.querySelector('.global-nav [data-view="settingsview"]')?.click();input.focus()});home.append(configure)}
 const sync=()=>{title.textContent=tr('Oracle motor · privát kapcsolat','Oracle runtime · private connection');caption.textContent=tr('Privát HTTPS-cím','Private HTTPS address');save.textContent=tr('Mentés és csatlakozás','Save and connect');clear.textContent=tr('Kapcsolat törlése','Remove connection');if(configure)configure.textContent=tr('Oracle kapcsolat beállítása','Configure Oracle connection');note.textContent=tr('A saját Tailscale-címeden keresztül ugyanebben a Mission Controlban vezérelheted a motort. A cím csak ezen az eszközön marad.','Control your own runtime in this Mission Control over your private Tailscale address. The address stays on this device.');};lang?.addEventListener('change',sync);sync();
}
