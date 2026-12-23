// Public Pages readback. A queued/unknown run is never a rollback trigger.
// Only an exact completed failure or byte-verified publication is definitive.
import {sha256,repository} from './project-workspace.mjs';
const ids=['MC-002','MC-003'],git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const pathOk=p=>typeof p==='string'&&/^sh9\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(p)&&p.split('/').every(s=>s!=='.'&&s!=='..');
export function createPagesReleaseObserver({readReceipt,fetcher=globalThis.fetch}){
 guard(typeof readReceipt==='function'&&typeof fetcher==='function','TRUSTED_PAGES_ADAPTER_REQUIRED');
 const request=url=>fetcher(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),headers:{accept:'application/json, */*;q=0.8'}});
 async function bytes(r,max){guard(r.ok&&r.body,'PAGES_READBACK_UNAVAILABLE');const parts=[];let size=0;for await(const c of r.body){size+=c.byteLength;guard(size<=max,'PAGES_READBACK_LIMIT');parts.push(Buffer.from(c))}return Buffer.concat(parts)}
 return async ({requestId,commit,manifestSha256,kind})=>{
  guard(ids.includes(requestId)&&git(commit)&&['release','rollback'].includes(kind),'PAGES_RECEIPT_INVALID');
  const r=await readReceipt(requestId);
  guard(r?.requestId===requestId&&r.kind==='whole-project'&&Array.isArray(r.files)&&r.files.length>0&&r.files.every(f=>pathOk(f.path))&&new Set(r.files.map(f=>f.path)).size===r.files.length,'PAGES_RECEIPT_INVALID');
  const files=kind==='release'?r.files:r.files.map(f=>({path:f.path,sha256:f.originalSha256}));
  guard(sha256(JSON.stringify(files))===manifestSha256,'PAGES_MANIFEST_MISMATCH');
  const binding={requestId,commit,manifestSha256};
  const res=await request('https://api.github.com/repos/'+repository+'/actions/runs?head_sha='+commit+'&event=push&per_page=30');
  const data=JSON.parse((await bytes(res,4000000)).toString('utf8'));
  const runs=(data.workflow_runs??[]).filter(x=>x.name==='pages build and deployment'&&x.head_sha===commit&&x.event==='push'&&Number.isSafeInteger(x.id)).sort((a,b)=>b.id-a.id);
  const run=runs[0];
  if(!run||run.status!=='completed')return {...binding,status:'PENDING'};
  if(run.conclusion==='failure')return {...binding,status:'FAIL',terminal:true,independentlyVerified:true};
  guard(run.conclusion==='success','PAGES_RUN_INCONCLUSIVE');
  for(const f of files){
   const url='https://zsoltandmonika-cloud.github.io/berlet-app/'+f.path.split('/').map(encodeURIComponent).join('/')+'?mc='+commit;
   const page=await request(url);
   if(f.sha256===null){guard(page.status===404,'PAGES_ORIGINAL_ABSENCE_UNVERIFIED');continue}
   guard(sha256(await bytes(page,4000000))===f.sha256,'PAGES_FILE_BYTES_UNVERIFIED');
  }
  return {...binding,status:'PASS',...(kind==='release'?{publishedBytesVerified:true}:{originalBytesVerified:true})};
 };
}
