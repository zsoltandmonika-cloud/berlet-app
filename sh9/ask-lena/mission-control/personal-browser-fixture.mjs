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
// Synthetic allowance data only in the isolated browser fixture.
const observedAt=Date.now(),usageCache={get:()=>({source:'codex-app-server',status:'observed',plan:'plus',observedAt,windows:{
 fiveHour:{kind:'fiveHour',windowDurationMins:300,usedPercent:4,remainingPercent:96,resetAtMs:observedAt+300000},
 weekly:{kind:'weekly',windowDurationMins:10080,usedPercent:25,remainingPercent:75,resetAtMs:observedAt+604800000}
},credits:{hasCredits:false,unlimited:false,balance:'0'}})};
const host='127.0.0.1:18792',server=createPersonalServer({worker,tickets:ticket,usageCache,gaugeUi:read('./codex-plan-gauge.mjs'),html:privateHtml(read('./index.html')),ui:read('./personal-runtime-ui.mjs'),i18n:read('./i18n.mjs'),host});
await new Promise(ok=>server.listen(18792,'127.0.0.1',ok));
console.log('READY '+ticket.issue());
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await worker.close();await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true});process.exit(0)});
