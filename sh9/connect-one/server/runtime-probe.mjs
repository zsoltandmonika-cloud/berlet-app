// No credentials, remote API calls, persistent service or production writes.
import assert from 'node:assert/strict';
import {createLocalRuntime,listenLocal} from './local-runtime.mjs';
import {createConnectOneService} from './service.mjs';
import {createShoAuthorizer} from './sho-authorizer.mjs';
import {createConnectOneHttp} from './http-handler.mjs';
import {createOAuthCallbackPage} from './oauth-callback-page.mjs';
assert.ok([createConnectOneService,createShoAuthorizer,createConnectOneHttp,createOAuthCallbackPage].every(fn=>typeof fn==='function'));
const server=createLocalRuntime({externalOrigin:'https://example.invalid',ready:false});
try{
 await listenLocal(server,8891);
 const url='http://127.0.0.1:8891/connect-one';
 const health=await fetch(url+'/health');
 assert.equal(health.status,200);
 assert.deepEqual(await health.json(),{service:'connect-one',mode:'configuration-required',ready:false});
 const denied=await fetch(url+'/v1/connections',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"profile":"z"}'});
 assert.equal(denied.status,503);
 assert.deepEqual(await denied.json(),{error:'configuration_required'});
 console.log('CONNECT_ONE_RUNTIME=PASS');
 console.log('LISTEN=127.0.0.1:8891');
 console.log('LIVE_OAUTH=DISABLED');
 console.log('PRODUCTION_DATABASE=UNTOUCHED');
}finally{await new Promise(resolve=>server.close(resolve))}
