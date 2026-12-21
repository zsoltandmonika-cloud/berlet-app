// Real browser/API integration fixture, with synthetic inference only.
import {createPersonalServer,ticketStore,privateHtml} from './personal-mission-server.mjs';
import {createDynamicMissions} from './dynamic-missions.mjs';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const dir=mkdtempSync(join(tmpdir(),'mc-personal-browser-'));
const ticket=ticketStore(join(dir,'tickets'));
const worker=createDynamicMissions({directory:join(dir,'state'),precheck:async()=>{},generate:async()=>{await new Promise(r=>setTimeout(r,150));return 'export function solve(x){return x+1}'},check:async(s,t)=>({qa:'PASS',sourceSha256:createHash('sha256').update(s).digest('hex'),cases:t.cases.length})});
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const host='127.0.0.1:18792',server=createPersonalServer({worker,tickets:ticket,html:privateHtml(read('./index.html')),ui:read('./personal-runtime-ui.mjs'),i18n:read('./i18n.mjs'),host});
await new Promise(ok=>server.listen(18792,'127.0.0.1',ok));
console.log('READY '+ticket.issue());
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await worker.close();await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true});process.exit(0)});
