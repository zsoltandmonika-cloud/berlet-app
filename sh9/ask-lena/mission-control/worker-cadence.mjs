// CR-024. Local desired interval only; never misrepresent it as effective scheduling.
export const intervals=Object.freeze([5,10,15,20,30,60]);
export const defaultInterval=15;
const key='sho-mc-worker-interval-draft-v1';
export function normalizeInterval(v){return (typeof v==='string'&&/^\d+$/.test(v)||typeof v==='number')&&intervals.includes(Number(v))?Number(v):null}
export function readInterval(storage){try{return normalizeInterval(storage.getItem(key))??defaultInterval}catch{return defaultInterval}}
export function saveInterval(storage,v){const n=normalizeInterval(v);if(n===null)throw Error('INVALID_INTERVAL');storage.setItem(key,String(n));return n}
const words={
 title:['Worker ütemezése','Worker scheduling'],
 label:['Saját motor kívánt intervalluma','Desired own-runtime interval'],
 effective:['Jelenlegi ChatGPT worker: óránként (utolsó ellenőrzés: 2026.12.20.)','Current ChatGPT worker: hourly (last verified 2026-12-20).'],
 note:['Helyi beállítási tervezet. A saját motor még nincs bekötve; ez nem módosítja a ChatGPT ütemezését.','Local configuration draft. The own runtime is not connected; this does not change the ChatGPT schedule.'],
 saved:['Kívánt intervallum mentve ezen az eszközön.','Desired interval saved on this device.'],
 failed:['A böngésző nem engedi a beállítás mentését.','This browser does not allow saving the setting.']
};
if(typeof document!=='undefined'){
 const select=document.getElementById('mc-worker-interval'),state=document.getElementById('mc-worker-interval-state');
 if(select&&state){
  let message=null;
  function render(){
   const en=document.documentElement.lang==='en';
   document.querySelectorAll('[data-mc-cadence]').forEach(el=>{el.textContent=words[el.dataset.mcCadence][en?1:0]});
   for(const option of select.options)option.textContent=option.value+(en?' min':' perc')+(option.value==='15'?(en?' (default)':' (alapértelmezett)'):'');
   state.textContent=message?words[message][en?1:0]:'';
  }
  select.value=String(readInterval(window.localStorage));
  select.addEventListener('change',()=>{try{saveInterval(window.localStorage,select.value);message='saved'}catch{message='failed';select.value=String(readInterval(window.localStorage))}render()});
  document.getElementById('language')?.addEventListener('change',()=>queueMicrotask(render));
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){select.value=String(readInterval(window.localStorage));render()}});
  render();
 }
}
