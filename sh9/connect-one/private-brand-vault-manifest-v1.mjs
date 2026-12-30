// SHO Private Brand Vault — isolated manifest validation, no I/O.
// Authenticated transport, asset decoding, hashing and session lifecycle are separate release gates.
export const VAULT_LIMITS=Object.freeze({entries:500,domains:1500,domainsPerEntry:20,assetBytes:131072,totalBytes:8388608,dimension:512});
const MIME=new Set(['image/png','image/webp']);
const KEY=/^[a-z0-9][a-z0-9-]{0,63}$(?![\s\S])/;
const HEX=/^[a-f0-9]{64}$(?![\s\S])/;
function isRecord(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null)}
function shape(v,keys){return isRecord(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))}
function fail(reason){throw new TypeError('Invalid private brand manifest: '+reason)}
function integer(v,min,max){return Number.isSafeInteger(v)&&v>=min&&v<=max}
export function normalizeVaultDomain(value){
 if(typeof value!=='string'||value.length>253||!value.includes('.'))return null;
 const d=value.toLowerCase();
 if(/[^a-z0-9.-]/.test(d))return null;
 const labels=d.split('.');
 if(labels.some(l=>!l.length||l.length>63||l.startsWith('-')||l.endsWith('-')))return null;
 if(!/^[a-z]{2,63}$/.test(labels.at(-1)))return null;
 return d;
}
export function compilePrivateBrandManifest(manifest,{reservedDomains=[]}={}){
 if(!shape(manifest,['schemaVersion','revision','entries'])||manifest.schemaVersion!==1||typeof manifest.revision!=='string'||!HEX.test(manifest.revision)||!Array.isArray(manifest.entries)||manifest.entries.length>VAULT_LIMITS.entries)fail('schema');
 if(!Array.isArray(reservedDomains))fail('reserved domains');
 const reserved=new Set();
 for(const d of reservedDomains){const n=normalizeVaultDomain(d);if(!n)fail('reserved domain');reserved.add(n)}
 const byDomain=new Map(),byKey=new Set(),byAsset=new Map();
 let bytes=0;
 for(const entry of manifest.entries){
  if(!shape(entry,['key','domains','assetId','sha256','mime','byteLength','width','height']))fail('entry shape');
  const {key,domains,assetId,sha256,mime,byteLength,width,height}=entry;
  if(typeof key!=='string'||!KEY.test(key)||byKey.has(key))fail('brand key');
  if(typeof sha256!=='string'||!HEX.test(sha256)||assetId!==sha256||!MIME.has(mime)||!integer(byteLength,1,VAULT_LIMITS.assetBytes)||!integer(width,32,VAULT_LIMITS.dimension)||!integer(height,32,VAULT_LIMITS.dimension))fail('asset metadata');
  if(!Array.isArray(domains)||!domains.length||domains.length>VAULT_LIMITS.domainsPerEntry)fail('domain count');
  if(byAsset.has(assetId))fail('duplicate asset');
  bytes+=byteLength;
  if(bytes>VAULT_LIMITS.totalBytes)fail('asset budget');
  const asset=Object.freeze({key,assetId,sha256,mime,byteLength,width,height});
  byAsset.set(assetId,asset);byKey.add(key);
  for(const raw of domains){
   const domain=normalizeVaultDomain(raw);
   if(!domain||raw!==domain||reserved.has(domain)||byDomain.has(domain)||byDomain.size>=VAULT_LIMITS.domains)fail('domain conflict or invalid domain');
   byDomain.set(domain,asset);
  }
 }
 const revision=manifest.revision;
 return Object.freeze({revision,domainCount:byDomain.size,assetCount:byAsset.size,totalBytes:bytes,assets:Object.freeze([...byAsset.values()]),lookup(value){const d=normalizeVaultDomain(value);return d?byDomain.get(d)??null:null}});
}
