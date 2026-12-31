const EXPECTED_SOURCE_SHA="a0b1056466ec465ef14f9b4b7592abe359f3db56e9698b79c65d274f9111bf1e";
// Offline, review-only. Input is exact export of live v50 (never commit export).
// No network, deployment, database, model calls, or secret reads.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
export function patchV50(bundle){
  if(bundle.slug!=='sho-lena-ulc-v1'||bundle.version!==50||bundle.ezbr_sha256!=='8ffe187b12af059013da463c9d99d41770d01a4dfd18b81f8b4ba4d23c1325dc')throw Error('wrong baseline');
  const src=bundle.files.find(f=>f.name==='index.ts').content;
  let s=src;
  function once(a,b){if(s.split(a).length!==2)throw Error('anchor mismatch: '+a.slice(0,75));s=s.replace(a,()=>b);}
  once("async function handler(req){","import {admitSearchTask} from './shared-edge-admission.mjs';\nasync function handler(req){");
  once(" const stream=new ReadableStream({start(s){",` const admission=await admitSearchTask({rpc,ownerId:owner,profile,requestId:crypto.randomUUID(),signal:controller.signal,
  authorize:async()=>{
   const fresh=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});
   if(!fresh.ok||(await fresh.json()).id!==owner)return false;
   const access=await rpc('sho_lena2_server',{p_uid:owner,p_profile:profile,p_op:'status',p_value:null});
   return access?.ready===true&&access.denied!==true;
  }});
 if(!admission.ok){req.signal.removeEventListener('abort',cancel);cancel();return json({error:admission.code==='busy'?'Léna és Lilli jelenleg egy másik feladaton dolgoznak.':'A közös AI-feladatvezérlő nem elérhető. Nem indult AI-hívás.',code:admission.code},admission.code==='busy'?409:503);}
 const stream=new ReadableStream({start(s){`);
  once("  async function paid(payload,web,signal,onEvent,label){\n   if(signal.aborted)", "  async function paid(payload,web,signal,onEvent,label){\n   const tracked=admission.activity.begin();let dispatched=false,terminal=false,accountingKnown=true;\n   try{\n   if(signal.aborted)");
  once("   const amount=reservation(payload,web),h=await guard('reserve',amount);\n   if(!h.ok||!h.id)throw Object.assign(Error('Cost Guard: nincs elegendő keret.'),{code:'BUDGET'});","   const amount=reservation(payload,web);accountingKnown=false;const h=await guard('reserve',amount);\n   if(h?.ok!==true||!h.id){accountingKnown=h?.ok===false&&!h.id;throw Object.assign(Error('Cost Guard: nincs elegendő keret.'),{code:'BUDGET'});}");
  // Cancellation during reserve must not leave a known unused hold open.
  // Never settle zero after dispatch or after an ambiguous provider outcome.
  once("   const r=await fetch('https://api.openai.com/v1/responses',{method:'POST'", "   if(signal.aborted){accountingKnown=false;const unused=await guard('settle',0,h.id);accountingKnown=unused.ok===true;throw new DOMException('Aborted','AbortError');}\n   dispatched=true;accountingKnown=false;\n   const r=await fetch('https://api.openai.com/v1/responses',{method:'POST'");
  once("   const u=await guard('settle',actual,h.id);if(!u.ok)throw Error('settlement failed');","   const u=await guard('settle',actual,h.id);if(!u.ok)throw Error('settlement failed');accountingKnown=true;");
  once("   if(!out)throw Error('missing response');","   if(!out)throw Error('missing response');\n   terminal=['completed','incomplete','failed','cancelled'].includes(out.status);");
  once("   }catch(error){send({...live,state:signal.aborted?'cancelled':'error'});throw error;}\n  }","   }catch(error){send({...live,state:signal.aborted?'cancelled':'error'});throw error;}\n   }finally{tracked.finish({terminal:accountingKnown&&(!dispatched||terminal)});}\n  }");
  once("    googleTask=imageSubject?(async()=>{\n     try{","    googleTask=imageSubject?(async()=>{\n     const tracked=admission.activity.begin();let terminal=false;\n     try{");
  once("      const result=await response.json();const rows=Array.isArray(result.images)?result.images:[];","      const result=await response.json();const rows=Array.isArray(result.images)?result.images:[];\n      // A reported provider failure is not evidence of remote quiescence.\n      terminal=Array.isArray(result.images)&&!result.error;");
  once("     }catch(e){tick('google_images_unavailable',{kind:String(e?.name||'Error')});return []}\n    })()", "     }catch(e){tick('google_images_unavailable',{kind:String(e?.name||'Error')});return []}\n     finally{tracked.finish({terminal});}\n    })()");
  once("   }finally{mediaRelay?.close();clearInterval(heart);req.signal.removeEventListener('abort',cancel);cancel();try{s.close()}catch{}}", "   }finally{mediaRelay?.close();clearInterval(heart);req.signal.removeEventListener('abort',cancel);cancel();\n    const closed=await admission.finish();if(!closed.ok)console.info('SHO shared task held: terminal proof or release unavailable');\n    try{s.close()}catch{}}");
  return s;
}
export async function build(input,out){
 const bundle=JSON.parse(await readFile(input,'utf8'));
 const patched=patchV50(bundle);
 // Check full source digest, not only metadata and patch anchors.
 const original=bundle.files.find(f=>f.name==='index.ts').content;
 if(createHash('sha256').update(original).digest('hex')!==EXPECTED_SOURCE_SHA)throw Error('source digest mismatch');
 await mkdir(out,{recursive:false});
 for(const f of bundle.files){
  if(basename(f.name)!==f.name||!/^[-a-zA-Z0-9_.]+\.(?:ts|mjs)$/.test(f.name))throw Error('unexpected file');
  await writeFile(join(out,f.name),f.name==='index.ts'?patched:f.content,{flag:'wx'});
 }
 const here=dirname(fileURLToPath(import.meta.url));
 for(const [a,b] of [['edge-admission.mjs','shared-edge-admission.mjs'],['controller.mjs','controller.mjs'],['stream-lifecycle.mjs','stream-lifecycle.mjs']])
  await writeFile(join(out,b),(await readFile(join(here,a),'utf8')).replace("../../connect-one/mail-reply-policy.mjs","./mail-reply-policy.mjs"),{flag:'wx'});
 await writeFile(join(out,'mail-reply-policy.mjs'),await readFile(join(here,'../../connect-one/mail-reply-policy.mjs')),{flag:'wx'});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('usage: node build-v50-review.mjs <export.json> <new-review-directory>');
 await build(process.argv[2],process.argv[3]);
}
