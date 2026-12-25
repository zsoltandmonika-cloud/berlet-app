// Progressive expert reading. The aggregate review still waits for every outcome.
export async function settleExpertReviews(jobs,run,onEarly){
 let settled=0,shown=false;
 const tasks=jobs.map(job=>Promise.resolve().then(()=>run(job)).then(value=>{
  settled++;
  if(!shown&&settled<jobs.length){
   // Observational callback only. Presentation cannot fail or change a review.
   try{shown=onEarly(job,value)===true}catch{}
  }
  return value;
 },reason=>{settled++;throw reason}));
 return Promise.allSettled(tasks);
}
export function partialExpertReading(job,out,ledger,sources,helpers){
 if(!job||!Array.isArray(job.checks)||!job.checks.length||out?.status!=='completed')return '';
 const raw=helpers.parseReview(out);
 if(!raw||raw.claim_inventory_complete!==true||raw.currency_ok!==true)return '';
 const n=helpers.normalizeReview(raw,ledger,job.checks,true);
 if(!n.valid||!n.currency||n.review.unresolved_conflict||
    !job.checks.every(k=>n.review.checks[k]==='pass')||
    n.review.claims.some(c=>c.status==='contradicted'))return '';
 const reading=helpers.reviewedReading(n,sources);
 if(!reading)return '';
 return reading.replace(/^Előzetesen alátámasztott megállapítások, a teljes ellenőrzés még nem zárult le:/,
 'Előzetesen alátámasztott megállapítások, az egyik szakmai ellenőrzés lezárult. A másik még folyamatban van; a teljes válasz változhat:');
}
