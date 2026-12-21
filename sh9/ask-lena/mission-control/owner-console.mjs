// Owner PC only; fixed SSH commands, no public listener.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const html="<!doctype html><html lang=\"hu\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"referrer\" content=\"no-referrer\"><title>SHO Mission Control · Private</title><link rel=\"stylesheet\" href=\"/style.css\"></head><body><header><strong>SHO / MISSION CONTROL</strong><small>PERSONAL OWNER CONSOLE · SSH</small></header><main><h1>Élő motorvezérlés</h1><p class=\"muted\">Oracle · privát tulajdonosi kapcsolat · nincs nyilvános API</p><div id=\"connection\" role=\"status\">Kapcsolódás…</div><section class=\"card\"><h2>Autonóm pilot</h2><p id=\"pilot\">Állapot lekérdezése…</p><progress id=\"pilotprogress\" max=\"2\" value=\"0\"></progress><div id=\"pilotreceipts\"></div></section><section class=\"card\"><h2>Forráskód-fejlesztés</h2><p id=\"title\">MC-CODE-PILOT-001</p><p id=\"status\">Állapot lekérdezése…</p><progress id=\"progress\" max=\"2\" value=\"0\"></progress><div class=\"metrics\"><div><small>Mérföldkő</small><strong id=\"steps\">—</strong></div><div><small>Igazolt eltelt idő</small><strong id=\"timer\">—</strong></div></div><div id=\"receipts\"></div><p id=\"reason\" role=\"status\"></p><label><input id=\"plan\" type=\"checkbox\"> Az automatikus fizetős kreditfelhasználás ki van kapcsolva; pontosan egy jóváhagyott forráskód-generálást engedélyezek a ChatGPT Plan alatt.</label><div class=\"actions\"><button id=\"start\" disabled>Start</button><button id=\"pause\" disabled>Pause</button><button id=\"resume\" disabled>Resume</button><button id=\"stop\" disabled>Stop</button></div><p class=\"muted\">A Pause és Stop a következő biztonságos határponton lép életbe. A kész jelölt felülvizsgálatra kerül, nem élesítésre.</p></section><footer>Privát PC-s kezelő · nem a hosztolt SHO PWA · az Oracle worker a böngésző bezárása után is működik.</footer></main><script src=\"/app.js\"></script></body></html>";
const css="*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:linear-gradient(145deg,#222832,#101015 55%) fixed;color:#f4f4f7;font:16px/1.5 system-ui,sans-serif;--accent:#d0d6df;--line:#555b66;--surface:#20232b;--muted:#b5bac5}header{position:sticky;top:0;padding:16px 22px;background:#14151af5;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:var(--accent)}header small,small,.muted,footer{color:var(--muted)}main{max-width:900px;margin:auto;padding:20px 16px 45px}h1{font:normal clamp(27px,4vw,42px)/1.15 Georgia,serif;color:var(--accent);margin:8px 0}h2{font-size:20px;color:var(--accent);margin:0 0 12px}.card{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:18px;margin:16px 0}progress{display:block;width:100%;height:13px;accent-color:#79d3ab;margin:12px 0 16px}.metrics,.actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.metrics>div{padding:10px;border:1px solid var(--line);border-radius:12px}.metrics strong{display:block;font:600 24px/1.3 system-ui}.receipt{border-top:1px solid var(--line);padding:10px 0;overflow-wrap:anywhere}.receipt small{display:block}.actions{margin-top:16px}button{font:inherit;min-height:44px;background:#15161c;color:inherit;border:1px solid var(--line);border-radius:12px;cursor:pointer}button:disabled{opacity:.42;cursor:not-allowed}#start:not(:disabled){background:var(--accent);color:#171419;font-weight:650}label{display:flex;gap:10px;align-items:flex-start;font-size:14px}input{accent-color:var(--accent);margin-top:4px}#connection{color:var(--muted)}#reason{color:#e8b56b}footer{font-size:13px}";
const js="\nlet token=location.hash.slice(1);\nhistory.replaceState(null,'',location.pathname);\nlet current=null,busy=false,inflight=false;\nconst $=id=>document.getElementById(id);\nconst fmt=x=>Number.isSafeInteger(x)&&x>=0?(x/1000).toFixed(3)+' mp':'—';\nconst states={idle:'IDLE',running:'RUNNING',paused:'PAUSED',completed:'COMPLETED',stopped:'STOPPED',blocked:'BLOCKED'};\nfunction receiptList(id,list){const root=$(id);root.replaceChildren();for(const r of list||[]){const d=document.createElement('div');d.className='receipt';const b=document.createElement('strong');b.textContent='M'+r.step+' · '+(r.qa==='PASS'?'QA PASS':r.kind==='source'?'Forrásjelölt elkészült':'Eredmény');const small=document.createElement('small');small.textContent=fmt(r.elapsedMs)+' · '+(r.artifactSha256||r.sha256||'').slice(0,20)+(r.cases?' · '+r.cases+' teszteset':'');d.append(b,small);root.append(d)}}\nfunction controls(){const s=current?.status;const fresh=!!current&&!busy&&!inflight;\n $('start').disabled=!(fresh&&s==='idle'&&$('plan').checked);\n $('pause').disabled=!(fresh&&s==='running'&&!current.control);\n $('resume').disabled=!(fresh&&s==='paused');\n $('stop').disabled=!(fresh&&['running','paused'].includes(s)&&current.control!=='stop');\n}\nfunction render(data){const p=data.pilot,c=data.code;if(p){$('pilot').textContent=p.mission+' · '+(states[p.status]||p.status)+' · '+p.completed+'/2';$('pilotprogress').value=p.completed;receiptList('pilotreceipts',p.receipts)}else{$('pilot').textContent='Nem elérhető';$('pilotprogress').value=0;receiptList('pilotreceipts',[])}\n current=c||null;\n if(c){$('title').textContent=c.title+' · '+c.target;$('status').textContent=(states[c.status]||c.status)+' · '+c.phase+(c.control?' · függőben: '+c.control:'');$('progress').value=c.completed;$('steps').textContent=c.completed+'/'+c.total;$('timer').textContent=c.startedAt===null?'—':fmt(Math.max(0,c.updatedAt-c.startedAt));$('reason').textContent=c.reason||'';receiptList('receipts',c.receipts)}\n else{$('status').textContent='A forráskód-worker nem elérhető';$('progress').value=0;$('steps').textContent='—';$('timer').textContent='—';$('reason').textContent='';receiptList('receipts',[])}\n $('connection').textContent=(p||c?'SSH · valódi szerverválasz':'SSH · nincs elérhető worker')+' · '+new Date().toLocaleTimeString('hu-HU');controls();\n}\nasync function call(path,body){if(!token)throw Error('SESSION_REQUIRED');const res=await fetch(path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});const d=await res.json();if(!res.ok)throw Error(d.error||'CONTROL_FAILED');return d}\nasync function refresh(){if(busy||inflight)return;inflight=true;controls();try{render(await call('/api/status'))}catch(e){current=null;$('connection').textContent='Kapcsolat megszakadt · '+e.message;$('status').textContent='Az előző állapot nem aktuális';$('pilot').textContent='Az előző állapot nem aktuális';$('progress').value=0;$('pilotprogress').value=0;receiptList('receipts',[]);receiptList('pilotreceipts',[])}finally{inflight=false;controls()}}\nasync function command(action){if(busy||inflight||!current)return;const rev=current.revision;if(action==='start'&&!$('plan').checked)return;busy=true;controls();try{await call('/api/command',{action,revision:rev,approvedPlanOnly:$('plan').checked});$('plan').checked=false;current=null}catch(e){$('reason').textContent=e.message;current=null}finally{busy=false;await refresh()}}\n$('plan').addEventListener('change',controls);for(const action of ['start','pause','resume','stop'])$(action).addEventListener('click',()=>command(action));\nrefresh();setInterval(refresh,5000);\n";

function argumentsFor(argv){
 const v={};for(let i=0;i<argv.length;i+=2){if(!['--host','--key','--port'].includes(argv[i])||argv[i+1]===undefined)throw Error('INVALID_ARGUMENTS');v[argv[i]]=argv[i+1]}
 const host=v['--host'],key=v['--key'],port=Number(v['--port']??8791);
 if(typeof host!=='string'||!/^ubuntu@[a-zA-Z0-9.-]{1,253}$/.test(host)||!key||!existsSync(resolve(key))||!Number.isInteger(port)||port<1024||port>65535)throw Error('INVALID_ARGUMENTS');
 return {host,key:resolve(key),port};
}
export function remoteCommand(target,action,revision){
 const files={pilot:'/home/ubuntu/.local/share/sho-mc-worker-v1/persistent-pilot-worker.mjs',code:'/home/ubuntu/.local/share/sho-mc-code-v1/code-task-worker.mjs'};
 if(!Object.hasOwn(files,target))throw Error('INVALID_TARGET');
 const options={status:'--status',start:'--start-plan-only',pause:'--pause',resume:'--resume',stop:'--stop'};
 if(!Object.hasOwn(options,action)||target==='pilot'&&action!=='status')throw Error('INVALID_ACTION');
 if(action!=='status'&&(!Number.isSafeInteger(revision)||revision<0))throw Error('INVALID_REVISION');
 return '/home/ubuntu/.local/node/bin/node '+files[target]+' '+options[action]+(action==='status'?'':' '+revision);
}
function remote(config,target,action,revision){
 const command=remoteCommand(target,action,revision);
 return new Promise((ok,no)=>{
  const child=spawn(process.platform==='win32'?'ssh.exe':'ssh',['-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=5','-i',config.key,config.host,command],{shell:false,windowsHide:true,stdio:['ignore','pipe','ignore']});
  let raw='',large=false;const timer=setTimeout(()=>child.kill(),10000);
  child.stdout.on('data',c=>{raw+=c;if(raw.length>65536){large=true;child.kill()}});
  child.on('error',()=>{clearTimeout(timer);no(Error('SSH_UNAVAILABLE'))});
  child.on('close',code=>{clearTimeout(timer);if(code!==0||large)return no(Error('REMOTE_CONTROL_UNAVAILABLE'));try{const v=JSON.parse(raw);if(!v||typeof v!=='object'||!Number.isSafeInteger(v.revision)||!['idle','running','paused','completed','stopped','blocked'].includes(v.status))throw Error();ok(v)}catch{no(Error('REMOTE_PROTOCOL_INVALID'))}});
 });
}
async function main(){
 const config=argumentsFor(process.argv.slice(2)),token=randomBytes(32).toString('base64url'),auth=Buffer.from('Bearer '+token),host='127.0.0.1:'+config.port,origin='http://'+host;
 let active=false;
 const server=createServer(async(req,res)=>{
  function send(status,body,type='application/json'){res.writeHead(status,{'content-type':type+'; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cross-origin-resource-policy':'same-origin'});res.end(type==='application/json'?JSON.stringify(body):body)}
  try{
   if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return send(403,{error:'LOCAL_OWNER_ONLY'});
   if(req.method==='GET'&&req.url==='/')return send(200,html,'text/html');
   if(req.method==='GET'&&req.url==='/style.css')return send(200,css,'text/css');
   if(req.method==='GET'&&req.url==='/app.js')return send(200,js,'application/javascript');
   const supplied=Buffer.from(req.headers.authorization??'');if(supplied.length!==auth.length||!timingSafeEqual(supplied,auth))return send(401,{error:'SESSION_REQUIRED'});
   if(active)return send(409,{error:'CONTROL_BUSY'});
   if(req.method==='GET'&&req.url==='/api/status'){
    active=true;try{const [p,c]=await Promise.allSettled([remote(config,'pilot','status'),remote(config,'code','status')]);return send(200,{pilot:p.status==='fulfilled'?p.value:null,code:c.status==='fulfilled'?c.value:null})}finally{active=false}
   }
   if(req.method==='POST'&&req.url==='/api/command'){
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{error:'ORIGIN_REQUIRED'});
    active=true;try{let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1024)return send(413,{error:'BODY_TOO_LARGE'})}const b=JSON.parse(raw);
     if(!['start','pause','resume','stop'].includes(b.action)||!Number.isSafeInteger(b.revision)||b.revision<0||(b.action==='start'&&b.approvedPlanOnly!==true))return send(400,{error:'APPROVAL_OR_REVISION_REQUIRED'});
     return send(200,await remote(config,'code',b.action,b.revision));
    }finally{active=false}
   }
   return send(404,{error:'NOT_FOUND'});
  }catch(e){return send(409,{error:/^[A-Z_]{1,80}$/.test(e?.message??'')?e.message:'CONTROL_FAILED'})}
 });
 server.requestTimeout=15000;
 await new Promise((ok,no)=>{server.once('error',no);server.listen(config.port,'127.0.0.1',ok)});
 console.log('PERSONAL_MISSION_CONTROL_READY (keep this terminal open while viewing)\n'+origin+'/#'+token+'\nNo remote port opened. Close with Ctrl+C. The Oracle workers continue.');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('CONSOLE_HOLD='+(/^[A-Z_]{1,80}$/.test(e?.message??'')?e.message:'START_FAILED'));process.exitCode=1});
