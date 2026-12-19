import {createAccessRequest,revokeRequest} from './access-policy.mjs';
// Volatile planning registry. These are requests only, never provider grants.
export function createRegistry(){
 const projects=new Map();
 let serial=0;
 function requireProject(id){const p=projects.get(id);if(!p)throw Error('UNKNOWN_PROJECT');return p}
 function snapshot(p){return {id:p.id,name:p.name,requests:p.requests.map(r=>({...r}))}}
 return Object.freeze({
  add(name){if(typeof name!=='string')throw Error('INVALID_NAME');name=name.trim();if(!name||name.length>160||projects.size>=30)throw Error('INVALID_NAME');if([...projects.values()].some(p=>p.name===name))throw Error('DUPLICATE_PROJECT');const p={id:'draft-'+(++serial),name,requests:[]};projects.set(p.id,p);return snapshot(p)},
  list(){return [...projects.values()].map(snapshot)},
  request(id,provider,resourceId,read,write){const p=requireProject(id);const r=createAccessRequest({projectId:id,provider,resourceId,read,write});const existing=p.requests.findIndex(x=>x.provider===provider&&x.resourceId===resourceId);if(existing<0){if(p.requests.length>=40)throw Error('REQUEST_LIMIT');p.requests.push(r)}else p.requests[existing]=r;return snapshot(p)},
  remove(id,provider,resourceId){const p=requireProject(id);p.requests=revokeRequest(p.requests,id,provider,resourceId);return snapshot(p)}
 });
}
