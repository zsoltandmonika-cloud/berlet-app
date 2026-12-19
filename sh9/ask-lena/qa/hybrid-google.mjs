// One pair of independent searches per authorized batch. No quota permission reuse.
// No live calls unless caller supplies an enabled shared ledger and approved public topic.
export function createGoogleResearchProviders({fetcher,apiKey,reserveFreeSearches,safeURL,now=()=>Date.now()}){
 if(!apiKey||typeof reserveFreeSearches!=='function')return [];
 let authorization, boundTopic, boundSignal;
 const used=new Set();
 async function read(url,signal){
  const r=await fetcher(url,{signal,redirect:'error'});if(!r.ok)throw Error('research provider unavailable');return r.json();
 }
 function authorize(signal){
  return authorization??=(async()=>{
   if(signal?.aborted)return false;
   const a=await read('https://serpapi.com/account.json?api_key='+encodeURIComponent(apiKey),signal);
   const remaining=Math.min(a.plan_searches_left,a.total_searches_left);
   const periodEnd=a.plan_renewal_date;
   if(a.account_status!=='Active'||a.plan_monthly_price!==0||a.extra_credits!==0||!Number.isSafeInteger(a.plan_searches_left)||!Number.isSafeInteger(a.total_searches_left)||!Number.isSafeInteger(remaining)||remaining<2||typeof a.account_id!=='string'||!a.account_id||typeof periodEnd!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)||!Number.isFinite(Date.parse(periodEnd))||Date.parse(periodEnd)<=now()||signal?.aborted)return false;
   // Account ID and renewal date originate only from the provider account response.
   // Shared ledger must cover every consumer, never grant on an unknown period,
   // and must not refund ambiguous/aborted upstream work automatically.
   return (await reserveFreeSearches({accountId:a.account_id,periodEnd,count:2,remaining}))===true;
  })();
 }
 const search=async(topic,signal,engine)=>{
  if(signal?.aborted||typeof topic!=='string'||!topic.trim()||used.has(engine))return null;
  if(boundTopic===undefined){boundTopic=topic;boundSignal=signal;}
  if(topic!==boundTopic||signal!==boundSignal)return null;
  used.add(engine);
  if(!await authorize(signal)||signal?.aborted)return null;
  const p=new URLSearchParams({engine,q:topic,gl:'hu',hl:'hu',api_key:apiKey});
  return read('https://serpapi.com/search.json?'+p.toString(),signal);
 };
 return [
  async(topic,{signal}={})=>{
   const d=await search(topic,signal,'google');if(!d)return {text:[]};
   return {text:(d.organic_results||[]).flatMap(r=>{const url=safeURL(r.link);return url?[{url,title:String(r.title||''),snippet:String(r.snippet||'')}]:[]})};
  },
  async(topic,{signal}={})=>{
   const d=await search(topic,signal,'google_images');if(!d)return {images:[]};
   return {images:(d.images_results||[]).flatMap(r=>{const image=safeURL(r.thumbnail)||safeURL(r.original),source=safeURL(r.link);return image&&source?[{image,source,label:String(r.title||r.source||topic)}]:[]})};
  }
 ];
}
