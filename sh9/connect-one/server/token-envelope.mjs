// Server-only AES-256-GCM envelope for durable OAuth credentials.
// Persist only the envelope; obtain keys from a server secret manager.
// Database authorization remains a separate mandatory boundary.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
function binding(context){
 const parts=['ownerId','profile','provider','issuer','subject'].map(k=>context?.[k]);
 if(parts.some(v=>typeof v!=='string'||!v||v.length>2048)||!['z','m'].includes(parts[1])||!['gmail','outlook','m365'].includes(parts[2]))throw Error('invalid_vault_binding');
 return JSON.stringify(['connect-one-v1',...parts]);
}
function keyFor(keys,id){
 if(typeof id!=='string'||!Object.hasOwn(keys,id))throw Error('vault_key_unavailable');
 const key=keys[id];
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('invalid_vault_key');
 return key;
}
function checkedGrant(grant){
 if(typeof grant?.accessToken!=='string'||!grant.accessToken||typeof grant.refreshToken!=='string'||!grant.refreshToken||!Number.isFinite(grant.expiresAt)||!Array.isArray(grant.scopes)||grant.scopes.some(s=>typeof s!=='string'))throw Error('invalid_vault_grant');
 return {accessToken:grant.accessToken,refreshToken:grant.refreshToken,expiresAt:grant.expiresAt,scopes:[...grant.scopes]};
}
function decode(value,limit){
 if(typeof value!=='string'||!value||value.length>limit||!/^[A-Za-z0-9_-]+$/.test(value))throw Error('invalid_envelope');
 const buffer=Buffer.from(value,'base64url');
 if(buffer.toString('base64url')!==value)throw Error('invalid_envelope');
 return buffer;
}
export function createTokenEnvelope({keys,activeKeyId}){
 keyFor(keys,activeKeyId);
 return Object.freeze({
  seal(context,grant){
   const aad=binding(context),payload=checkedGrant(grant),iv=randomBytes(12);
   const clear=Buffer.from(JSON.stringify(payload),'utf8');
   if(clear.length>190000)throw Error('invalid_vault_grant');
   const cipher=createCipheriv('aes-256-gcm',keyFor(keys,activeKeyId),iv);
   cipher.setAAD(Buffer.from(aad));
   const encrypted=Buffer.concat([cipher.update(clear),cipher.final()]);
   return {version:1,keyId:activeKeyId,iv:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),ciphertext:encrypted.toString('base64url')};
  },
  open(context,envelope){
   const aad=binding(context);
   if(envelope?.version!==1)throw Error('invalid_envelope');
   const key=keyFor(keys,envelope.keyId),iv=decode(envelope.iv,16),tag=decode(envelope.tag,22),ciphertext=decode(envelope.ciphertext,262144);
   if(iv.length!==12||tag.length!==16)throw Error('invalid_envelope');
   try{
    const decipher=createDecipheriv('aes-256-gcm',key,iv);
    decipher.setAAD(Buffer.from(aad));decipher.setAuthTag(tag);
    const plain=Buffer.concat([decipher.update(ciphertext),decipher.final()]);
    return checkedGrant(JSON.parse(plain.toString('utf8')));
   }catch{throw Error('vault_authentication_failed')}
  }
 });
}
