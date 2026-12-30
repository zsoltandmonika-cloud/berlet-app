// Session-scoped private asset catalog. No network or persistent storage here.
// Transport must enforce server-side authorization and bounded reads.
// Built-in resolver and live mail UI are deliberately not modified.
import {compilePrivateBrandManifest} from './private-brand-vault-manifest-v1.mjs';
function fail(reason){throw Error('private_brand_'+reason)}
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const same=(a,b)=>a?.profile===b?.profile&&a?.ownerId===b?.ownerId&&a?.sessionId===b?.sessionId;
function validScope(s){return ['m','z'].includes(s?.profile)&&typeof s.ownerId==='string'&&s.ownerId.length>0&&typeof s.sessionId==='string'&&s.sessionId.length>0}
function pngSignature(b){return b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)&&String.fromCharCode(...b.slice(12,16))==='IHDR'}
function webpSignature(b){return b.length>=16&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'}
export function createPrivateBrandSession({currentScope,loadAsset,decodeImage,digest=bytes=>crypto.subtle.digest('SHA-256',bytes),createUrl=blob=>URL.createObjectURL(blob),revokeUrl=url=>URL.revokeObjectURL(url),reservedDomains=[]}={}){
 if(![currentScope,loadAsset,decodeImage,digest,createUrl,revokeUrl].every(f=>typeof f==='function'))fail('configuration');
 const reserved=Object.freeze([...reservedDomains]);
 let generation=0,active=null,pending=null;
 const revoke=urls=>{for(const url of urls.values())try{revokeUrl(url)}catch{}};
 function clear(){
  generation++;pending?.abort();pending=null;
  if(active)revoke(active.urls);active=null;
 }
 function lookup(domain){
  if(!active)return null;
  let scope;try{scope=currentScope()}catch{clear();return null}
  if(!same(scope,active.scope)){clear();return null}
  const a=active.index.lookup(domain);
  return a?Object.freeze({key:a.key,src:active.urls.get(a.assetId),domain:domain.toLowerCase(),revision:active.index.revision}):null;
 }
 async function install(manifest,scope){
  clear();
  try{if(!validScope(scope)||!same(currentScope(),scope))return false}catch{return false}
  const bound=Object.freeze({profile:scope.profile,ownerId:scope.ownerId,sessionId:scope.sessionId});
  const ticket=generation,controller=new AbortController(),urls=new Map();pending=controller;
  const ensure=()=>{if(controller.signal.aborted||ticket!==generation||!same(currentScope(),bound))fail('session_changed')};
  try{
   const index=compilePrivateBrandManifest(manifest,{reservedDomains:reserved});
   for(const asset of index.assets){
    ensure();
    const response=await loadAsset({scope:bound,revision:index.revision,assetId:asset.assetId,signal:controller.signal,maxBytes:asset.byteLength});
    ensure();
    if(response?.mime!==asset.mime||!(response.bytes instanceof Uint8Array)||response.bytes.byteLength!==asset.byteLength)fail('asset_size_or_type');
    const bytes=new Uint8Array(response.bytes);
    if(!(asset.mime==='image/png'?pngSignature(bytes):webpSignature(bytes)))fail('signature');
    if(hex(await digest(bytes))!==asset.sha256)fail('digest');
    ensure();
    const blob=new Blob([bytes],{type:asset.mime}),size=await decodeImage(blob);
    ensure();
    if(size?.width!==asset.width||size?.height!==asset.height)fail('dimensions');
    const url=createUrl(blob);
    if(typeof url!=='string'||!url.startsWith('blob:'))fail('object_url');
    urls.set(asset.assetId,url);
   }
   ensure();active={scope:bound,index,urls};return true;
  }catch{revoke(urls);return false}
  finally{if(pending===controller)pending=null}
 }
 return Object.freeze({install,lookup,clear});
}
