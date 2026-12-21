import test from 'node:test';
import assert from 'node:assert/strict';
import {privateRuntimeUrl} from './personal-runtime-link.mjs';
test('only clean HTTPS or loopback HTTP origin navigation; no tokens, credentials or paths',()=>{
 assert.equal(privateRuntimeUrl('http://127.0.0.1:8792'),'http://127.0.0.1:8792/');
 assert.equal(privateRuntimeUrl('https://personal.example/'),'https://personal.example/');
 for(const u of ['http://example.com/','https://x/a','https://x/?token=a','https://x/#ticket=x','https://user:pass@x/','javascript:alert(1)'])assert.equal(privateRuntimeUrl(u),null);
});
