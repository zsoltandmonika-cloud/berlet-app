import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePrivateBrandManifest,normalizeVaultDomain,VAULT_LIMITS} from './private-brand-vault-manifest-v1.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
const entry=(overrides={})=>({key:'example',domains:['example.com','mail.example.com'],assetId:a,sha256:a,mime:'image/png',byteLength:4096,width:128,height:128,...overrides});
const manifest=(entries=[entry()])=>({schemaVersion:1,revision:b,entries});
test('exact lookup, immutable records, no suffix or name guessing',()=>{
 const m=compilePrivateBrandManifest(manifest());
 assert.equal(m.lookup('MAIL.EXAMPLE.COM').key,'example');
 for(const d of ['example.com.evil.test','fake-example.com','new.example.com','https://example.com','a@example.com','example.com.',' example.com','exаmple.com',null])assert.equal(m.lookup(d),null);
 assert.equal(m.domainCount,2);assert.equal(m.totalBytes,4096);assert.ok(Object.isFrozen(m.assets[0]));
});
test('empty catalog and invalid domain inputs',()=>{
 assert.equal(compilePrivateBrandManifest(manifest([])).lookup('example.com'),null);
 for(const d of ['localhost','127.0.0.1','x..com','-x.com','x-.com','x.com\n','x.com/path','x.com:443','a'.repeat(64)+'.com'])assert.equal(normalizeVaultDomain(d),null);
});
test('reject collisions with embedded brands and between entries',()=>{
 assert.throws(()=>compilePrivateBrandManifest(manifest(),{reservedDomains:['EXAMPLE.COM']}));
 assert.throws(()=>compilePrivateBrandManifest(manifest([entry(),entry({key:'other',assetId:b,sha256:b})])));
 assert.throws(()=>compilePrivateBrandManifest(manifest([entry(),entry({key:'other',domains:['other.com']})])));
 assert.throws(()=>compilePrivateBrandManifest(manifest([entry({domains:['example.com','example.com']})])));
});
test('reject unknown fields, external URLs, active formats and invalid metadata',()=>{
 for(const overrides of [{url:'https://example.com/logo.png'},{mime:'image/svg+xml'},{mime:'text/html'},{assetId:'../asset'},{sha256:b},{width:0},{height:513},{byteLength:VAULT_LIMITS.assetBytes+1},{key:'__proto__'},{domains:['EXAMPLE.COM']},{domains:['*.example.com']},{domains:['name@example.com']}])assert.throws(()=>compilePrivateBrandManifest(manifest([entry(overrides)])));
 assert.throws(()=>compilePrivateBrandManifest({...manifest(),profileEmail:'test@example.com'}));
 assert.throws(()=>compilePrivateBrandManifest({...manifest(),schemaVersion:2}));
});
test('reject excessive entry and cumulative byte budgets atomically',()=>{
 assert.throws(()=>compilePrivateBrandManifest(manifest(Array(VAULT_LIMITS.entries+1).fill(entry()))));
 const entries=Array.from({length:65},(_,i)=>{const h=i.toString(16).padStart(64,'0');return entry({key:'brand-'+i,domains:['b'+i+'.example.com'],assetId:h,sha256:h,byteLength:VAULT_LIMITS.assetBytes})});
 assert.throws(()=>compilePrivateBrandManifest(manifest(entries)),/asset budget/);
});

test('reject trailing control characters in catalog identifiers',()=>{
 assert.throws(()=>compilePrivateBrandManifest(manifest([entry({key:'example\n'})])));
 assert.throws(()=>compilePrivateBrandManifest({...manifest(),revision:b+'\n'}));
 assert.throws(()=>compilePrivateBrandManifest(manifest([entry({assetId:a+'\n',sha256:a+'\n'})])));
});
