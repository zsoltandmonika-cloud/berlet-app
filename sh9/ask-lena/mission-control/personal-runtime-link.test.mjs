import test from 'node:test';
import assert from 'node:assert/strict';
import {privateRuntimeUrl} from './personal-runtime-link.mjs';
test('only tailnet HTTPS and the specific SSH local endpoint; no credentials or URL secrets',()=>{
 assert.equal(privateRuntimeUrl('http://127.0.0.1:8792'),'http://127.0.0.1:8792/');
 assert.equal(privateRuntimeUrl('https://sho-gateway.example.ts.net/'),'https://sho-gateway.example.ts.net/');
 for(const u of ['https://example.com/','https://x.ts.net.evil.com/','http://x.ts.net/','https://x.ts.net:9999/','http://127.0.0.1:8080/','https://x.ts.net/a','https://x.ts.net/?token=a','https://x.ts.net/#ticket=x','https://user:pass@x.ts.net/','javascript:alert(1)'])assert.equal(privateRuntimeUrl(u),null);
});
