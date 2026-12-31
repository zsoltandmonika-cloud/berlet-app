// Offline only. Never commit live bundles or credentials.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {patchV50} from './build-v50-review.mjs';
export const BASELINES=Object.freeze({
  "sho-lena-ulc-v1": {
    "version": 50,
    "hash": "8ffe187b12af059013da463c9d99d41770d01a4dfd18b81f8b4ba4d23c1325dc",
    "files": {
      "index.ts": "a0b1056466ec465ef14f9b4b7592abe359f3db56e9698b79c65d274f9111bf1e",
      "smart-evidence.mjs": "324c00c755330e94fc69f9ce91401ec8198eeac5dc6810560a2cdb8c77819660",
      "incremental-reading.mjs": "ebf7b725050d7a05538ea871ad41da8a7114cdfeda80bdd1248641174a955229",
      "progressive-review.mjs": "4a61ab898577f795fd4598c06808ed30467fa73fd89e92c74ed2facf99411f3d",
      "hybrid-memory-context.mjs": "539237b0b80dfc659209687bff7c5abfcbd201d198017850f7868d1fab405ce0",
      "hypersearch-routing.mjs": "cb23060f5623f03ec555a236b2621cad42e9aa38e9e4497d42c428912901ac21",
      "hypersearch-adaptive.mjs": "324d5c686bb2b9cc67278b84238c86a24c1280c52a66f58283303ca5a8f98f68",
      "selector-policy.mjs": "4c2bec1963b85e471911e1e5f57f7b410aa3c951aa8c9a92adc398260da38061",
      "media-relay.mjs": "b5b0419c73cd44c9c65520bca84ba67be7db217bfc0d02828e9b72b12752a4e8"
    }
  },
  "sho-lena-cognitive-v1": {
    "version": 14,
    "hash": "7c9c601dbe4f5f071a55165a97f29cad67230537e6afa59523c6d8b94354bb09",
    "files": {
      "index.ts": "689ad33a039adf0b9330b3e3b8960e747573a811445c8c65dbbec134245b136b"
    }
  },
  "sho-lena-universal-input-v1": {
  "version": 8,
  "hash": "54048d563c3d1978ab8c89ae3cc9872f2dcadf56691040f4015c81edb1be5be8",
  "files": {
    "index.ts": "2d69fab64065d5028a9f728ec0689f79d1e17b0138e261de5fa483da08893486",
    "handler.mjs": "914f72247c8128335be6181cdb8ba42e05bf975fde40986ae1d8f8239e060899"
  }
},
  "sho-lena2": {
    "version": 19,
    "hash": "1166e1e30ae1b38dce0142c5e3c2901acbc69bdc9b7e6f21b50279d085e7256e",
    "files": {
      "index.ts": "c32663b4a23fcfba76c9e68210b09bc7dce2d70b0c909185f79c075c8faffdc2",
      "pics.ts": "d67f558ad863799fe7c22e14f3dfc8e75242321b19484ea934961fa25cfe1c4a"
    }
  }
});
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error('anchor mismatch: '+a.slice(0,100));return s.replace(a,()=>b);}
export function patchUlcChild(s){return replaceOnce(s,"headers:{origin,authorization:auth,apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({action:'image',profile:data.profile,subject:imageSubject})","headers:{origin,authorization:auth,apikey:anon,'Content-Type':'application/json','x-sho-image-parent':admission.imageChildFence},body:JSON.stringify({action:'image',profile:data.profile,subject:imageSubject})")}
export function patchCognitive(s){
 const p=(a,b)=>{s=replaceOnce(s,a,b)};
 p("async function handler(req){","import {admitSearchTask} from './shared-edge-admission.mjs';\nimport {claimImageChild,trackedBranch,providerTerminal} from './shared-image-child.mjs';\nasync function handler(req){");
 p(" mark('vault_start');const row=",` const slotRpc=async(name,args)=>{
  const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!response.ok)throw Error('storage');return response.json();
 };
 const fresh=async()=>{const r=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});if(!r.ok||(await r.json()).id!==owner)return false;const a=await rpc('status');return !!a&&a.denied!==true&&(data.action==='image'||a.ready===true)};
 const admit=signal=>admitSearchTask({rpc:slotRpc,ownerId:owner,profile,requestId:crypto.randomUUID(),signal,authorize:fresh});
 const unavailable=g=>json({error:g.code==='busy'?'Léna és Lilli másik feladaton dolgoznak.':'A közös AI-feladatvezérlő nem elérhető.',code:g.code},g.code==='busy'?409:503);
 const parent=req.headers.get('x-sho-image-parent');
 if(parent!==null&&data.action!=='image')return json({error:'Tiltott részfeladat.'},403);
 mark('vault_start');const row=`);
 p("  try{return json({images:await googleImage(subject,Deno.env.get('SERPAPI_KEY'),req.signal)})}catch{return json({images:[],error:'A Google Images keresés nem érhető el.'})}",`  if(parent!==null){
   if(req.signal.aborted||!await fresh()||!await claimImageChild({rpc:slotRpc,ownerId:owner,profile,fence:parent}))return json({error:'Tiltott részfeladat.'},403);
   try{return json({images:await googleImage(subject,Deno.env.get('SERPAPI_KEY'),req.signal)})}catch{return json({images:[],error:'A Google Images keresés nem érhető el.'})}
  }
  const imageAdmission=await admit(req.signal);if(!imageAdmission.ok)return unavailable(imageAdmission);
  try{return json({images:await trackedBranch(imageAdmission.activity,()=>googleImage(subject,Deno.env.get('SERPAPI_KEY'),req.signal),Array.isArray)})}catch{return json({images:[],error:'A Google Images keresés nem érhető el.'})}
  finally{const g=await imageAdmission.finish();if(!g.ok)console.info('SHO shared image task held');}`);
 p(" const stream=new ReadableStream({start(s){"," const admission=await admit(controller.signal);if(!admission.ok){req.signal.removeEventListener('abort',cancel);cancel();return unavailable(admission)}\n const stream=new ReadableStream({start(s){");
 p("  void(async()=>{\n   try{\n    tick('api_request'","  void(async()=>{\n   const tracked=admission.activity.begin();let dispatched=false,terminal=false,accounted=false;\n   try{\n    if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');dispatched=true;\n    tick('api_request'");
 p("    if(!out)throw Error('response missing');","    if(!out)throw Error('response missing');terminal=providerTerminal(out);");
 p("let updated=spent,accounted=false;","let updated=spent;accounted=cost===0&&providerTerminal(out);");
 p("updated=u.spent??spent;accounted=true","updated=u.spent??spent;accounted=Number.isSafeInteger(u.spent)&&u.spent>=0");
 p("   finally{clearInterval(heartbeat);req.signal.removeEventListener('abort',cancel);try{s.close()}catch{}}","   finally{tracked.finish({terminal:!dispatched||terminal&&accounted});clearInterval(heartbeat);req.signal.removeEventListener('abort',cancel);const g=await admission.finish();if(!g.ok)console.info('SHO shared cognitive task held');try{s.close()}catch{}}");
 return s;
}
export function patchLegacy(s){
 const p=(a,b)=>{s=replaceOnce(s,a,b)};
 p("async function handler(req:Request){","import {admitSearchTask} from './shared-edge-admission.mjs';\nimport {trackedBranch,providerTerminal} from './shared-image-child.mjs';\nasync function handler(req:Request){");
 p(" async function run(emit=null,signal=null,report=null){",` const slotRpc=async(name,args)=>{
  const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!response.ok)throw Error('storage');return response.json();
 };
 const admission=await admitSearchTask({rpc:slotRpc,ownerId:owner,profile,requestId:crypto.randomUUID(),signal:req.signal,authorize:async()=>{
  const r=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:Deno.env.get('SUPABASE_ANON_KEY')!},signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!r.ok||(await r.json()).id!==owner)return false;const a=await rpc('status');return a?.ready===true&&a.denied!==true;
 }});
 if(!admission.ok)return json({error:admission.code==='busy'?'Léna és Lilli másik feladaton dolgoznak.':'A közös AI-feladatvezérlő nem elérhető.',code:admission.code},admission.code==='busy'?409:503);
 async function run(emit=null,signal=null,report=null){`);
 p("  if(cancel?.aborted)throw new DOMException('Aborted','AbortError');\n  stage(payload.model===LILLI?","  const tracked=admission.activity.begin();let dispatched=false,terminal=false,accounted=false;\n  try{\n  if(cancel?.aborted)throw new DOMException('Aborted','AbortError');\n  stage(payload.model===LILLI?");
 p("  const res=await fetch('https://api.openai.com/v1/responses',","  dispatched=true;const res=await fetch('https://api.openai.com/v1/responses',");
 p("  const out=preview?await readLenaStream(res,preview,stage):await res.json();","  const out=preview?await readLenaStream(res,preview,stage):await res.json();terminal=providerTerminal(out);");
 p("  const cost=costNano(out,payload.model);\n  if(cost>0&&Number.isSafeInteger(cost)){try{spent=(await rpc('usage',String(cost))).spent??spent}catch{console.warn('Usage accounting unavailable')}}\n  return out;","  const cost=costNano(out,payload.model);accounted=cost===0&&terminal;\n  if(cost>0&&Number.isSafeInteger(cost)){try{const u=await rpc('usage',String(cost));spent=u.spent??spent;accounted=Number.isSafeInteger(u.spent)&&u.spent>=0}catch{console.warn('Usage accounting unavailable')}}\n  return out;\n  }finally{tracked.finish({terminal:!dispatched||terminal&&accounted})}");
 p("const offersTask=productOffers(base,auth,offerSubject).catch(","const offersTask=trackedBranch(admission.activity,()=>productOffers(base,auth,offerSubject),Array.isArray).catch(");
 p("const googleTask=googleBridge(googleTopic,'web',Deno.env.get('SERPAPI_KEY')?.trim(),Deno.env.get('SHO_GOOGLE_RESEARCH_ENABLED')==='true',fetch,()=>googleSignal).then(","const googleTask=trackedBranch(admission.activity,()=>googleBridge(googleTopic,'web',Deno.env.get('SERPAPI_KEY')?.trim(),Deno.env.get('SHO_GOOGLE_RESEARCH_ENABLED')==='true',fetch,()=>googleSignal),v=>['disabled','cached','reserve','quota_unknown','ok','empty'].includes(v?.status)).then(");
 p("const directTask=directProductEvidence(offerSubject).catch(","const directTask=trackedBranch(admission.activity,()=>directProductEvidence(offerSubject),Array.isArray).catch(");
 p(" if(data.stream===true&&!route.privateData)return streamedReply(run,req.signal);\n return await run(null,req.signal);"," const admittedRun=async(...args)=>{try{return await run(...args)}finally{const g=await admission.finish();if(!g.ok)console.info('SHO shared legacy task held')}};\n if(data.stream===true&&!route.privateData)return streamedReply(admittedRun,req.signal);\n return await admittedRun(null,req.signal);");
 return s;
}
export function patchAttachment(s){
 const p=(a,b)=>{s=replaceOnce(s,a,b)};
 p("// Separate private attachment lane. No ULC/web/history/memory routing.","// Separate private attachment lane. No ULC/web/history/memory routing.\nimport {admitSearchTask} from './shared-edge-admission.mjs';\nimport {providerTerminal,trackedBranch} from './shared-image-child.mjs';");
 p("const rpc=async(name,args)=>{","const rpc=async(name,args)=>{");
 p("   const payload={model:d.config.model,instructions:d.instructions,input:d.input};",`   // Acquire before even the external token-count request; the same private
   // payload and provider logic are otherwise preserved.
   const admission=await admitSearchTask({rpc:async(name,args)=>{
    const r=await fetcher(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'});
    if(!r.ok)throw Error('storage');return r.json();
   },ownerId:owner,profile:d.profile,requestId:crypto.randomUUID(),signal:req.signal,authorize:async()=>{
    const r=await fetcher(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:signal(6000),redirect:'error'});
    if(!r.ok||(await r.json()).id!==owner)return false;
    const a=await rpc('sho_lena2_server',{p_uid:owner,p_profile:d.profile,p_op:'status',p_value:null});return a?.ready===true&&a.denied!==true;
   }});
   if(!admission.ok)return json({error:admission.code==='busy'?'Léna és Lilli másik feladaton dolgoznak.':'A közös AI-feladatvezérlő nem elérhető.',code:admission.code},admission.code==='busy'?409:503);
   try{
   const payload={model:d.config.model,instructions:d.instructions,input:d.input};`);
 p("   const count=await provider('/input_tokens',payload,35000);\n   if(!count.ok){await count.body?.cancel();return json({error:'A fájl feldolgozása vagy tokenbecslése nem sikerült. Nem indult válaszgenerálás.'},422)}\n   const tokens=(await count.json()).input_tokens;",`   const tokens=await trackedBranch(admission.activity,async()=>{
    if(req.signal.aborted)throw new DOMException('Aborted','AbortError');
    const count=await provider('/input_tokens',payload,35000);
    if(!count.ok){await count.body?.cancel();throw new InputError('A fájl feldolgozása vagy tokenbecslése nem sikerült. Nem indult válaszgenerálás.',422)}
    return (await count.json()).input_tokens;
   },x=>Number.isSafeInteger(x)&&x>=0);`);
 p("   const hold=await guard('reserve',reserve);\n   if(!hold.ok||!hold.id)return json({error:'A Cost Guard nem enged további hívást.'},429);",`   const tracked=admission.activity.begin();let dispatched=false,terminal=false,accountingKnown=false;
   try{
   const hold=await guard('reserve',reserve);
   if(hold?.ok!==true||!hold.id){accountingKnown=hold?.ok===false&&!hold.id;return json({error:'A Cost Guard nem enged további hívást.'},429)}
   if(req.signal.aborted){
    // Use independent accounting transport even when the browser disconnected.
    const rr=await fetcher(base+'/rest/v1/rpc/sho_lena_ulc_v1_guard',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_uid:owner,p_profile:d.profile,p_op:'settle',p_id:hold.id,p_amount:0}),signal:AbortSignal.timeout(6000),redirect:'error'});
    accountingKnown=rr.ok&&(await rr.json())?.ok===true;return json({error:'Megszakítva.'},499);
   }
   dispatched=true;`);
 p("   const out=await r.json(),u=out?.usage;","   const out=await r.json(),u=out?.usage;terminal=providerTerminal(out);");
 p("   if(!settled.ok)return json({error:'A költségelszámolás nem igazolható.'},502);","   if(!settled.ok)return json({error:'A költségelszámolás nem igazolható.'},502);\n   accountingKnown=true;");
 p("  }catch(e){if(e instanceof InputError)",`   }finally{tracked.finish({terminal:accountingKnown&&(!dispatched||terminal)})}
   }finally{const g=await admission.finish();if(!g.ok)console.info('SHO shared attachment task held')}
  }catch(e){if(e instanceof InputError)`);
 return s;
}
export function patchGlobalBundle(bundle){
 const spec=BASELINES[bundle.slug];if(!spec||bundle.version!==spec.version||bundle.ezbr_sha256!==spec.hash||!Array.isArray(bundle.files)||bundle.files.length!==Object.keys(spec.files).length)throw Error('wrong baseline');
 const seen=new Set();for(const f of bundle.files){if(!Object.hasOwn(spec.files,f.name)||seen.has(f.name)||createHash('sha256').update(f.content).digest('hex')!==spec.files[f.name])throw Error('source digest mismatch');seen.add(f.name)}
 if(bundle.slug==='sho-lena-universal-input-v1')return patchAttachment(bundle.files.find(f=>f.name==='handler.mjs').content);
 const source=bundle.files.find(f=>f.name==='index.ts').content;
 return bundle.slug==='sho-lena-ulc-v1'?patchUlcChild(patchV50(bundle)):bundle.slug==='sho-lena-cognitive-v1'?patchCognitive(source):patchLegacy(source);
}
export async function build(input,out){
 const bundle=JSON.parse(await readFile(input,'utf8')),patched=patchGlobalBundle(bundle);
 await mkdir(out,{recursive:false});
 for(const f of bundle.files){if(basename(f.name)!==f.name)throw Error('invalid path');await writeFile(join(out,f.name),f.name===(bundle.slug==='sho-lena-universal-input-v1'?'handler.mjs':'index.ts')?patched:f.content,{flag:'wx'})}
 const here=dirname(fileURLToPath(import.meta.url));
 for(const [a,b] of [['edge-admission.mjs','shared-edge-admission.mjs'],['controller.mjs','controller.mjs'],['stream-lifecycle.mjs','stream-lifecycle.mjs'],['shared-image-child.mjs','shared-image-child.mjs'],['../../connect-one/mail-reply-policy.mjs','mail-reply-policy.mjs']])await writeFile(join(out,b),(await readFile(join(here,a),'utf8')).replace('../../connect-one/mail-reply-policy.mjs','./mail-reply-policy.mjs'),{flag:'wx'});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(process.argv.length!==4)throw Error('usage: node build-global-admission-review.mjs <export.json> <new-directory>');await build(process.argv[2],process.argv[3])}
