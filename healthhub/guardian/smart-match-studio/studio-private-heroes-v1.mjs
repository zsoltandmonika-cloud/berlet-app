/* Private, device-local artwork: no network or legacy storage access. */
const KEYS=["home-office","office-home","home-family","family-home","office-party","party-home"];
export function validateHeroPack(doc){
 if(doc?.version!==1||!doc.images||Object.keys(doc.images).length!==KEYS.length)throw Error("Érvénytelen hero csomag.");
 const images={};
 for(const k of KEYS){const src=doc.images[k];if(typeof src!=="string"||src.length>600000||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))throw Error("Érvénytelen hero kép: "+k);
 const bytes=atob(src.slice(23));if(bytes.slice(0,4)!=="RIFF"||bytes.slice(8,12)!=="WEBP")throw Error("Nem WebP kép: "+k);images[k]=src;}
 return {version:1,images};
}
function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open("sho-smart-match-private-heroes-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("packs");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("A helyi képtár foglalt."));});}
export async function readHeroPack(){const db=await open();try{return await new Promise((resolve,reject)=>{const q=db.transaction("packs","readonly").objectStore("packs").get("current");q.onsuccess=()=>{try{resolve(q.result?validateHeroPack(q.result):null)}catch(e){reject(e)}};q.onerror=()=>reject(q.error)})}finally{db.close()}}
export async function saveHeroPack(doc){const pack=validateHeroPack(doc);await Promise.all(Object.values(pack.images).map(src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve();img.onerror=()=>reject(Error("Sérült hero kép."));img.src=src})));const db=await open();try{await new Promise((resolve,reject)=>{const tx=db.transaction("packs","readwrite");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);tx.objectStore("packs").put(pack,"current")});return pack}finally{db.close()}}
