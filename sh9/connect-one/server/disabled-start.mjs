// Private HTTPS routing test only. Does not read credentials or connect to a database.
import {createLocalRuntime,listenLocal} from './local-runtime.mjs';
const origin=process.env.CO_PREVIEW_ORIGIN;
if(!/^https:\/\/[a-z0-9.-]+\.ts\.net:8443$/.test(origin??''))throw Error('invalid_preview_origin');
const server=createLocalRuntime({externalOrigin:origin,ready:false});
await listenLocal(server,8891);
console.log('CONNECT_ONE_PREVIEW=DISABLED_OAUTH');
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>server.close(()=>process.exit(0)));
