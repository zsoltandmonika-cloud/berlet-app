import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccessRequest,effectiveAccess,revokeRequest} from './access-policy.mjs';
const request=createAccessRequest({projectId:'project-a',provider:'github',resourceId:'owner/repo'});
const grant={...request,verified:true,revoked:false,issuedAt:100,expiresAt:200};
const deny={read:false,write:false};
const fixtures=[
 ['requested read/write defaults',()=>assert.deepEqual([request.read,request.write],[true,true])],
 ['missing provider evidence',()=>assert.deepEqual(effectiveAccess(request,null,150),deny)],
 ['verified exact grant',()=>assert.deepEqual(effectiveAccess(request,grant,150),{read:true,write:true})],
 ['provider read-only',()=>assert.deepEqual(effectiveAccess(request,{...grant,write:false},150),{read:true,write:false})],
 ['request read-only',()=>assert.deepEqual(effectiveAccess({...request,write:false},grant,150),{read:true,write:false})],
 ['cross project denied',()=>assert.deepEqual(effectiveAccess(request,{...grant,projectId:'project-b'},150),deny)],
 ['cross provider denied',()=>assert.deepEqual(effectiveAccess(request,{...grant,provider:'dropbox'},150),deny)],
 ['cross resource denied',()=>assert.deepEqual(effectiveAccess(request,{...grant,resourceId:'owner/other'},150),deny)],
 ['wildcard rejected',()=>assert.throws(()=>createAccessRequest({...request,resourceId:'*'}))],
 ['expired denied',()=>assert.deepEqual(effectiveAccess(request,grant,200),deny)],
 ['future grant denied',()=>assert.deepEqual(effectiveAccess(request,grant,99),deny)],
 ['revoked denied',()=>assert.deepEqual(effectiveAccess(request,{...grant,revoked:true},150),deny)],
 ['unverified denied',()=>assert.deepEqual(effectiveAccess(request,{...grant,verified:false},150),deny)],
 ['missing revocation state denied',()=>assert.deepEqual(effectiveAccess(request,{...grant,revoked:undefined},150),deny)],
 ['invalid provider rejected',()=>assert.throws(()=>createAccessRequest({...request,provider:'unknown'}))],
 ['invalid permission rejected',()=>assert.throws(()=>createAccessRequest({...request,read:'true'}))],
 ['empty access rejected',()=>assert.throws(()=>createAccessRequest({...request,read:false,write:false}))],
 ['invalid time denied',()=>assert.deepEqual(effectiveAccess(request,grant,NaN),deny)],
 ['request removal is exact',()=>assert.deepEqual(revokeRequest([request,{...request,projectId:'project-b'}],'project-a','github','owner/repo'),[{...request,projectId:'project-b'}])],
];
for(const [name,fn] of fixtures)test(name,fn);
