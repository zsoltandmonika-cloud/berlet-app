// Virtual inbox folders. Rules only; no persisted message bodies or subjects.
import {accountKey,normalizeRecord} from './account-model.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SMART_ACCOUNT_LIMIT=12;
export const SMART_BUILTINS=Object.freeze([
 Object.freeze({id:'all-inbox',name:'Összes beérkezett',accountKeys:null,query:'',unreadOnly:false}),
 Object.freeze({id:'all-unread',name:'Összes olvasatlan',accountKeys:null,query:'',unreadOnly:true})
]);
export const connectionKey=c=>accountKey(c.profile,c.provider,c.connectionId);
function validKey(key){
 if(typeof key!=='string'||key.length>100)return false;
 try{const [p,v,id]=JSON.parse(key);return uuid.test(id)&&accountKey(p,v,id)===key}catch{return false}
}
export function projectSmartFolders(value,{allowedKeys,dropMissing=false}={}){
 if(!Array.isArray(value)||value.length>20)throw Error('invalid_smart_folders');
 const seen=new Set(),allowed=allowedKeys===undefined?null:new Set(allowedKeys);
 return value.map(r=>{
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).some(k=>!['id','name','accountKeys','query','unreadOnly'].includes(k))||!uuid.test(r.id??'')||seen.has(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>80||/[\x00-\x1f\x7f]/.test(r.name)||typeof r.query!=='string'||r.query.length>200||/[\x00-\x1f\x7f]/.test(r.query)||typeof r.unreadOnly!=='boolean')throw Error('invalid_smart_folders');
  if(r.accountKeys!==null&&(!Array.isArray(r.accountKeys)||r.accountKeys.length>SMART_ACCOUNT_LIMIT||!r.accountKeys.every(validKey)||new Set(r.accountKeys).size!==r.accountKeys.length))throw Error('invalid_smart_folders');
  if(allowed&&!dropMissing&&r.accountKeys?.some(k=>!allowed.has(k)))throw Error('invalid_smart_folders');
  seen.add(r.id);
  return {id:r.id,name:r.name.trim(),accountKeys:r.accountKeys===null?null:r.accountKeys.filter(k=>!allowed||allowed.has(k)),query:r.query.trim(),unreadOnly:r.unreadOnly};
 });
}
export function smartSources(profile,connections,rule){
 if(!['z','m'].includes(profile)||!Array.isArray(connections))throw Error('invalid_smart_folders');
 const r=SMART_BUILTINS.find(x=>x===rule)||projectSmartFolders([rule])[0];
 const owned=connections.filter(c=>c.profile===profile&&(r.accountKeys===null||r.accountKeys.includes(connectionKey(c))));
 const active=owned.filter(c=>c.status==='active');
 return {sources:active.slice(0,SMART_ACCOUNT_LIMIT),unavailable:owned.length-active.length,limited:active.length>SMART_ACCOUNT_LIMIT};
}
export function mergeSmartSnapshots(profile,rule,sources,snapshots){
 const byKey=new Map(sources.filter(c=>c.profile===profile).map(c=>[connectionKey(c),c]));
 const seenSources=new Set(),merged=new Map();
 let complete=true,failed=0;
 for(const {accountKey:key,result} of snapshots){
  if(!byKey.has(key)||seenSources.has(key))throw Error('invalid_smart_snapshot');
  seenSources.add(key);
  if(!result){complete=false;failed++;continue}
  if(result.accountKey!==key||result.kind!=='mail'||!Array.isArray(result.rows))throw Error('invalid_smart_snapshot');
  if(result.complete!==true)complete=false;
  const c=byKey.get(key),account={profile,provider:c.provider,id:c.connectionId,key};
  for(const row of result.rows){
   if(row.profile!==profile||row.accountKey!==key||row.kind!=='mail')throw Error('invalid_smart_snapshot');
   const r=normalizeRecord(account,'mail',row);
   merged.set(r.key,r);
  }
 }
 if(seenSources.size!==byKey.size){complete=false;failed+=byKey.size-seenSources.size}
 const q=rule.query.toLocaleLowerCase('hu-HU');
 const rows=[...merged.values()].filter(r=>(!rule.unreadOnly||r.unread)&&(!q||r.title.toLocaleLowerCase('hu-HU').includes(q))).sort((a,b)=>b.at.localeCompare(a.at)||a.key.localeCompare(b.key));
 return {rows,complete,failed};
}
