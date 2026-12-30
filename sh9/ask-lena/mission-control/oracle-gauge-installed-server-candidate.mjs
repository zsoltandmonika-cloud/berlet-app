// Same Mission Control HTML, privately self-hosted on the owner's VM.
// No hosted PWA credentials, public listener, cloud proxy or cross-origin API.
import {createServer} from 'node:http';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,unlinkSync,readdirSync,existsSync,chmodSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createDynamicMissions} from './dynamic-missions.mjs';
import {generateSource} from './codex-source-adapter.mjs';
import {preflight} from './code-qa.mjs';
import {checkDynamic} from './dynamic-qa.mjs';
import {createUsageCache} from './codex-plan-usage-cache.mjs';
import {createProjectControlStatus} from './project-control-status.mjs';
const runtime='/run/sho-mc-dynamic-v1';
const port=8792,origin='http://127.0.0.1:'+port;
const hash=x=>createHash('sha256').update(x).digest('hex');
const secret=()=>randomBytes(32).toString('base64url');
function privateDir(dir){mkdirSync(dir,{recursive:true,mode:0o700});const st=lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED')}
export function ticketStore(dir,now=Date.now){
 privateDir(dir);
 return {
  issue(){
   for(const name of readdirSync(dir)){if(!/^[a-f0-9]{64}$/.test(name))continue;const p=join(dir,name);try{const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid())continue;if(Number(readFileSync(p,'utf8'))<=now())unlinkSync(p)}catch{}}
   if(readdirSync(dir).length>=20)throw Error('TICKET_LIMIT');
   const token=secret();writeFileSync(join(dir,hash(token)),String(now()+120000),{flag:'wx',mode:0o600});return token
  },
  consume(token){
   if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
   const path=join(dir,hash(token));
   try{const st=lstatSync(path);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>32)return false;const expires=Number(readFileSync(path,'utf8'));unlinkSync(path);return Number.isSafeInteger(expires)&&expires>now()}catch{return false}
  }
 }
}
const readAsset=name=>readFileSync(fileURLToPath(new URL(name,import.meta.url)),'utf8');
export function privateHtml(template){
 // Reuse the production UI's exact CSS and structure. Replace only controllers
 // in the private copy; never load public realtime or account configuration.
 const clean=template.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/gi,'')
  .replace(/<meta\b[^>]*name=["']sho-mc-realtime["'][^>]*>/gi,'')
  .replace('</head>','<meta name="sho-mc-personal" content="owner-local"><script type="module" src="/personal-runtime-ui.mjs"></script></head>');
 if(!clean.includes('id="home-view"')||!clean.includes('id="mission"')||!clean.includes('id="mc-lap"'))throw Error('PWA_TEMPLATE_MISMATCH');
 return clean
}
export async function fullPreflight(){
 await preflight();
 const task={exportName:'solve',cases:[{input:1,throws:false,expected:2},{input:0,throws:false,expected:1},{input:null,throws:true}]};
 const e=await checkDynamic('export function solve(x){if(typeof x!=="number")throw Error("bad");return x+1}',task);
 let rejected=false;try{await checkDynamic('export function solve(x){return 0}',task)}catch(e){if(e.message==='INDEPENDENT_QA_FAILED')rejected=true}
 if(!rejected||e.cases!==3)throw Error('DYNAMIC_QA_NEGATIVE_CONTROL_FAILED');return e.cases
}
async function body(req,max=200000){
 if(req.headers['content-type']!=='application/json')throw Error('JSON_REQUIRED');
 let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>max)throw Error('BODY_LIMIT');chunks.push(c)}
 const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_BODY');return value
}
export function createPersonalServer({worker,tickets,html,ui,i18n,host='127.0.0.1:8792',now=Date.now,tailnetOwner=null,pwaOrigin=null,projectStatus=null,projectControl=null,usageCache=null,gaugeUi=''}){
 const mobile=tailnetOwner!==null;
 if(mobile&&(!/^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(host)||!validOwner(tailnetOwner)))throw Error('INVALID_TAILNET_CONFIG');
 const localOrigin=(mobile?'https://':'http://')+host,sessions=new Map(),pwaSessions=new Map(),cookieName=mobile?'__Host-sho_mc_session':'sho_mc_session';
 if(pwaOrigin!==null&&(!mobile||pwaOrigin!=='https://zsoltandmonika-cloud.github.io'))throw Error('INVALID_PWA_ORIGIN');
 const cookieAttrs='; HttpOnly; SameSite=Strict; Path=/'+(mobile?'; Secure':'');
 // Never reject an authorized owner login due to abandoned browser sessions.
 // Bound memory by reclaiming least recently used tokens, not blocking login.
 const PWA_IDLE_MS=2*3600000, COOKIE_IDLE_MS=8*3600000, SESSION_CACHE_CAPACITY=128;
 function issueSession(store,ttl){
  const t=now();for(const [k,v] of store)if(v<=t)store.delete(k);
  while(store.size>=SESSION_CACHE_CAPACITY)store.delete(store.keys().next().value);
  const token=secret(),expiresAt=t+ttl;store.set(hash(token),expiresAt);return {token,expiresAt}
 }
 function touchSession(store,key,ttl){
  const t=now(),expires=store.get(key);if(!expires||expires<=t){store.delete(key);return null}
  store.delete(key);store.set(key,t+ttl);return key
 }
 function pwaAuth(req){
  const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??'');if(!match)return null;
  return touchSession(pwaSessions,hash(match[1]),PWA_IDLE_MS)
 }
 function auth(req){
  const cookie=(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));
  const token=cookie?.slice(cookieName.length+1);
  if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
  const key=hash(token);return mobile?touchSession(sessions,key,COOKIE_IDLE_MS):((sessions.get(key)??0)>now()?key:(sessions.delete(key),null))
 }
 return createServer(async(req,res)=>{
  const isPwa=typeof req.url==='string'&&req.url.startsWith('/pwa-api/');let cors={},renewedCookie={};
  function send(status,data,type='application/json',headers={}){
   res.writeHead(status,{'content-type':type+'; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'referrer-policy':'no-referrer','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin',...cors,...renewedCookie,...headers});
   res.end(type==='application/json'?JSON.stringify(data):data)
  }
  try{
   // The mobile handler is ONLY bound to a mode-0600 Unix socket in a 0700 directory.
   // Tailscale Serve strips spoofed identity headers. No identity-header auth on TCP.
   const transportOK=mobile?req.socket.remoteAddress===undefined&&req.headers['tailscale-user-login']===tailnetOwner&&req.headers['x-forwarded-proto']==='https':req.socket.remoteAddress==='127.0.0.1'&&!req.headers['tailscale-user-login'];
   // Serve's Unix reverse proxy rewrites Host to localhost and overwrites
   // X-Forwarded-Host with the original HTTPS authority. Trust this only
   // on our private Unix transport, with the exact enrolled owner and HTTPS.
   const hostOK=mobile?req.headers.host==='localhost'&&req.headers['x-forwarded-host']===host:req.headers.host===host;
   const originOK=isPwa?!!pwaOrigin&&req.headers.origin===pwaOrigin:!req.headers.origin||req.headers.origin===localOrigin;
   if(!transportOK||!hostOK||!originOK){
    if(mobile)console.warn('MOBILE_GATE_DENIED '+JSON.stringify({unix:req.socket.remoteAddress===undefined,ownerPresent:typeof req.headers['tailscale-user-login']==='string',ownerMatch:req.headers['tailscale-user-login']===tailnetOwner,https:req.headers['x-forwarded-proto']==='https',backendHost:req.headers.host==='localhost',forwardedHost:req.headers['x-forwarded-host']===host,originOK}));
    return send(403,{error:'PRIVATE_OWNER_ONLY'})
   }
   const path=isPwa?'/api/'+req.url.slice('/pwa-api/'.length):req.url,method=req.method;
   if(isPwa){
    // Browser direct to owner-only Unix socket via Serve. No provider token,
    // cookies, cloud relay, wildcard CORS or public listener.
    if(!/^\/api\/(?:login|logout|projects(?:\/MC-00[23]\/command)?|missions(?:\/m-[a-f0-9-]{36}(?:\/command|\/artifact\/[1-6]\/(?:candidate|original|qa))?)?)$/.test(path))return send(404,{error:'NOT_FOUND'});
    cors={'access-control-allow-origin':pwaOrigin,'vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers','cross-origin-resource-policy':'cross-origin'};
    if(method==='OPTIONS'){
     const requested=req.headers['access-control-request-method'],headers=String(req.headers['access-control-request-headers']??'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
     if(!['GET','POST'].includes(requested)||headers.some(x=>!['authorization','content-type'].includes(x)))return send(403,{error:'PREFLIGHT_DENIED'});
     const extra=req.headers['access-control-request-private-network']==='true'?{'access-control-allow-private-network':'true'}:{};
     return send(204,null,'application/json',{'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'Authorization, Content-Type','access-control-max-age':'120',...extra})
    }
    if(method!=='GET'&&method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});
   }
   if(method==='GET'&&(path==='/'||path==='/index.html'))return send(200,html,'text/html');
   if(method==='GET'&&path==='/personal-runtime-ui.mjs')return send(200,ui,'application/javascript');
   if(method==='GET'&&path==='/i18n.mjs')return send(200,i18n,'application/javascript');
   if(method==='GET'&&path==='/codex-plan-gauge.mjs'&&gaugeUi)return send(200,gaugeUi,'application/javascript');
   if(method==='POST'&&req.headers.origin!==(isPwa?pwaOrigin:localOrigin))return send(403,{error:'ORIGIN_REQUIRED'});
   if(method==='POST'&&path==='/api/login'){
    const b=await body(req,1024);
    if(isPwa){
     if(b.tailnet!==true||b.personalControl!==true)return send(401,{error:'OWNER_LOGIN_REQUIRED'});
     const {token,expiresAt}=issueSession(pwaSessions,PWA_IDLE_MS);
     return send(200,{authenticated:true,sessionToken:token,expiresAt,mode:'personal-self-hosted-control'})
    }
    if(mobile?b.tailnet!==true:!tickets.consume(b.ticket))return send(401,{error:mobile?'TAILNET_LOGIN_REQUIRED':'TICKET_EXPIRED_OR_INVALID'});
    const {token}=issueSession(sessions,COOKIE_IDLE_MS);
    // Loopback HTTP only, inside SSH. No browser storage and no URL session credential.
    return send(200,{authenticated:true},'application/json',{'set-cookie':cookieName+'='+token+cookieAttrs+'; Max-Age=28800'})
   }
   const session=isPwa?pwaAuth(req):auth(req);if(!session)return send(401,{error:'OWNER_LOGIN_REQUIRED'});
   if(mobile&&!isPwa){const token=(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));renewedCookie={'set-cookie':token+cookieAttrs+'; Max-Age=28800'}}
   if(method==='POST'&&path==='/api/logout'){if(isPwa){pwaSessions.delete(session);return send(200,{loggedOut:true})}sessions.delete(session);return send(200,{loggedOut:true},'application/json',{'set-cookie':cookieName+'='+cookieAttrs+'; Max-Age=0'})}
   if(path==='/api/projects'){
    if(method!=='GET')return send(405,{error:'METHOD_NOT_ALLOWED'});
    if(!projectStatus)return send(503,{error:'PROJECT_STATUS_UNAVAILABLE'});
    const snapshot=projectStatus.list();return send(200,projectControl?{...snapshot,autonomy:projectControl.list(),...(typeof projectControl.observer==='function'?{observer:projectControl.observer()}: {}),...(typeof projectControl.integration==='function'?{integration:projectControl.integration()}: {})}:snapshot);
   }
   const projectCommand=/^\/api\/projects\/(MC-00[23])\/command$/.exec(path??'');
   if(projectCommand){
    if(method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});
    if(!projectControl)return send(503,{error:'PROJECT_CONTROL_NOT_AVAILABLE'});
    return send(200,await projectControl.command(projectCommand[1],await body(req,512)));
   }
   if(method==='GET'&&path==='/api/missions'){
    let codexUsage={source:'codex-app-server',status:'unavailable'};
    try{if(usageCache)codexUsage=usageCache.get()}catch{}
    return send(200,{missions:worker.list(),active:worker.active,mode:'personal-self-hosted',productionWrites:false,codexUsage});
   }
   if(method==='POST'&&path==='/api/missions')return send(201,worker.create(await body(req)));
   const m=/^\/api\/missions\/(m-[a-f0-9-]{36})(?:\/(command|artifact)(?:\/([1-6])\/(candidate|original|qa))?)?$/.exec(path??'');
   if(!m)return send(404,{error:'NOT_FOUND'});
   const [,id,action,step,kind]=m;
   if(method==='GET'&&!action)return send(200,worker.get(id));
   if(method==='POST'&&action==='command'&&!step){const b=await body(req,2048);if(!Number.isSafeInteger(b.revision)||!['start','pause','resume','stop'].includes(b.action))throw Error('INVALID_COMMAND');if(['start','resume'].includes(b.action)&&projectControl?.observer?.().mode==='development-execution'&&projectControl.observer().status==='RUNNING')throw Error('PROJECT_EXECUTION_BUSY');return send(200,worker.command(id,b.action,b.revision,b.approval))}
   if(method==='GET'&&action==='artifact'&&step&&kind)return send(200,worker.artifact(id,Number(step),kind));
   return send(405,{error:'METHOD_NOT_ALLOWED'})
  }catch(e){return send(409,{error:/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'REQUEST_REJECTED'})}
 })
}
function validOwner(s){return typeof s==='string'&&s.length<=254&&/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+$/.test(s)}
// Enrollment is local and owner-readable only. No account is derived from Tailscale
// identity, passed by a browser, written to logs or assumed from a CLI login.
export function readGaugeOwnerAccount(home=homedir()){
 try{
  const dir=join(home,'.config/sho-mc-gauge'),path=join(dir,'owner-email');
  const d=lstatSync(dir),s=lstatSync(path);
  if(!d.isDirectory()||d.isSymbolicLink()||d.uid!==process.getuid()||(d.mode&0o077)!==0||!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>320)return undefined;
  const email=readFileSync(path,'utf8').trim();
  return validOwner(email)?email:undefined;
 }catch{return undefined}
}
async function main(){
 const action=process.argv[2];process.umask(0o077);
 if(action==='--sandbox-check'){console.log('DYNAMIC_HARDENED_QA=PASS CASES='+await fullPreflight());return}
 if(action==='--issue-ticket'){
  if(process.platform!=='linux'||process.getuid()===0||!existsSync(runtime))throw Error('OWNER_RUNTIME_REQUIRED');
  console.log(ticketStore(join(runtime,'tickets')).issue());return
 }
 if(action!=='--serve'||process.platform!=='linux'||process.getuid()===0||!process.env.CREDENTIALS_DIRECTORY)throw Error('OWNER_RUNTIME_REQUIRED');
 privateDir(runtime);
 const tickets=ticketStore(join(runtime,'tickets'));
 const worker=createDynamicMissions({directory:join(homedir(),'.local/state/sho-mc-dynamic-v1'),generate:generateSource,check:checkDynamic,precheck:fullPreflight});
 const projectStatus=createProjectControlStatus();
 const {createProductionProjectControl}=await import('./project-live-control.mjs');
 const projectControl=await createProductionProjectControl();
 const usageCache=createUsageCache({expectedEmail:readGaugeOwnerAccount()});
 const assets={worker,tickets,projectStatus,projectControl,usageCache,gaugeUi:readAsset('./codex-plan-gauge.mjs'),html:privateHtml(readAsset('./index.html')),ui:readAsset('./personal-runtime-ui.mjs'),i18n:readAsset('./i18n.mjs')};
 const server=createPersonalServer(assets);
 server.requestTimeout=20000;server.headersTimeout=10000;
 await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok)});
 let mobileServer=null;const host=process.env.SHO_MC_TAILNET_HOST,owner=process.env.SHO_MC_TAILNET_OWNER;
 if(host||owner){
  if(!host||!validOwner(owner))throw Error('INVALID_TAILNET_CONFIG');
  const socket=join(runtime,'mobile.sock');
  if(existsSync(socket)){const st=lstatSync(socket);if(!st.isSocket()||st.uid!==process.getuid())throw Error('UNSAFE_MOBILE_SOCKET');unlinkSync(socket)}
  mobileServer=createPersonalServer({...assets,html:assets.html.replace('</head>','<meta name="sho-mc-tailnet" content="owner-only"></head>'),host,tailnetOwner:owner,pwaOrigin:process.env.SHO_MC_PWA_ORIGIN||null});
  mobileServer.requestTimeout=20000;mobileServer.headersTimeout=10000;
  await new Promise((ok,no)=>{mobileServer.once('error',no);mobileServer.listen(socket,ok)});chmodSync(socket,0o600);
  console.log('PERSONAL_MOBILE_SOCKET=READY OWNER_GATE=ENABLED');
 }
 let projectTick=null,projectTimer=null,stopping=false;
 if(projectControl.integration().mode==='development-execution'){
  const tick=()=>{
   if(stopping||projectTick||worker.active)return;
   projectTick=projectControl.cycle().then(r=>console.log('PROJECT_SCHEDULER='+JSON.stringify({status:r.status,reason:r.reason??null,requestId:r.requestId??null,projectStatus:r.projectStatus??null,completedMilestones:r.completedMilestones??null}))).catch(()=>console.error('PROJECT_SCHEDULER=HOLD')).finally(()=>{projectTick=null});
  };
  projectTimer=setInterval(tick,15000);tick();
  console.log('PROJECT_DEVELOPMENT_SCHEDULER=ACTIVE AUTO_ARM=NO RELEASE=BLOCKED');
 }
 console.log('PERSONAL_MISSION_RUNTIME=READY LISTENER=LOOPBACK HOSTED_ACCESS=DISABLED AUTO_START=NO');
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{stopping=true;if(projectTimer)clearInterval(projectTimer);server.close();mobileServer?.close();await worker.close();if(projectTick)await projectTick;process.exit(0)})
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('PERSONAL_RUNTIME_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'START_FAILED'));process.exitCode=1});
