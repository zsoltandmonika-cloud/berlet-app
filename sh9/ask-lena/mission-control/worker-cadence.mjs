// CR-024. Local desired mode and interval; never represent them as effective scheduling.
export const intervals=Object.freeze([5,10,15,20,30,60]);
export const defaultInterval=15,defaultMode='interval';
const key='sho-mc-worker-interval-draft-v1',modeKey='sho-mc-worker-mode-draft-v1';
export function normalizeInterval(v){return (typeof v==='string'&&/^\d+$/.test(v)||typeof v==='number')&&intervals.includes(Number(v))?Number(v):null}
export function readInterval(storage){try{return normalizeInterval(storage.getItem(key))??defaultInterval}catch{return defaultInterval}}
export function saveInterval(storage,v){const n=normalizeInterval(v);if(n===null)throw Error('INVALID_INTERVAL');storage.setItem(key,String(n));return n}
export function readMode(storage){try{return storage.getItem(modeKey)==='persistent'?'persistent':defaultMode}catch{return defaultMode}}
export function saveMode(storage,v){if(!['interval','persistent'].includes(v))throw Error('INVALID_MODE');storage.setItem(modeKey,v);return v}
const words={
 title:['Worker ütemezése','Worker scheduling'],
 mode:['Saját motor kívánt üzemmódja','Desired own-runtime mode'],
 intervalMode:['Interval Mode','Interval Mode'],
 persistentMode:['Persistent Worker Mode','Persistent Worker Mode'],
 label:['Saját motor kívánt intervalluma','Desired own-runtime interval'],
 persistentNote:['A következő végrehajtható feladat azonnali indítása; üres sor esetén eseményre vár. Még nincs aktív saját motor.','Dispatch the next eligible task without delay; await events when idle. Own runtime is not active yet.'],
 effective:['Jelenlegi ChatGPT worker: óránként (utolsó ellenőrzés: 2026.12.20.)','Current ChatGPT worker: hourly (last verified 2026-12-20).'],
 note:['Helyi beállítási tervezet. A saját motor még nincs bekötve; ez nem módosítja a ChatGPT ütemezését.','Local configuration draft. The own runtime is not connected; this does not change the ChatGPT schedule.'],
 saved:['Kívánt üzemmód és intervallum mentve ezen az eszközön.','Desired mode and interval saved on this device.'],
 failed:['A böngésző nem engedi a beállítás mentését.','This browser does not allow saving the setting.']
};
if(typeof document!=='undefined'){
 const select=document.getElementById('mc-worker-interval'),mode=document.getElementById('mc-worker-mode'),state=document.getElementById('mc-worker-interval-state'),note=document.getElementById('mc-persistent-note');
 if(select&&mode&&state&&note){
  let message=null;
  function load(){select.value=String(readInterval(window.localStorage));mode.value=readMode(window.localStorage)}
  function render(){
   const en=document.documentElement.lang==='en';
   document.querySelectorAll('[data-mc-cadence]').forEach(el=>{el.textContent=words[el.dataset.mcCadence][en?1:0]});
   for(const option of select.options)option.textContent=option.value+(en?' min':' perc')+(option.value==='15'?(en?' (default)':' (alapértelmezett)'):'');
   mode.disabled=false;
   select.disabled=mode.value==='persistent';
   note.hidden=mode.value!=='persistent';
   state.textContent=message?words[message][en?1:0]:'';
  }
  load();
  select.addEventListener('change',()=>{try{saveInterval(window.localStorage,select.value);message='saved'}catch{message='failed';load()}render()});
  mode.addEventListener('change',()=>{try{saveMode(window.localStorage,mode.value);message='saved'}catch{message='failed';load()}render()});
  document.getElementById('language')?.addEventListener('change',()=>queueMicrotask(render));
  window.addEventListener('storage',e=>{if([key,modeKey,null].includes(e.key)){load();render()}});
  window.addEventListener('pageshow',()=>{load();render()});
  render();
  mode.dataset.mcReady='true';
 }
}
