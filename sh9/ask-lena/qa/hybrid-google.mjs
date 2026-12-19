// No network. Google text and image endpoints are started concurrently only after
// an explicitly authorized server-side topic and atomic quota reservation.
// This adapter is not enabled by the candidate patch.
export function createGoogleResearchProviders({fetcher,apiKey,reserveFreeSearches,safeURL}){
 if(!apiKey||typeof reserveFreeSearches!=='function')return [];
 let authorization;
 async function read(url,signal){
  const r=await fetcher(url,{signal,redirect:'error'});if(!r.ok)throw Error('research provider unavailable');return r.json();
 }
 function authorize(signal){
  return authorization??=(async()=>{
   const account=await read('https://serpapi.com/account.json?api_key='+encodeURIComponent(apiKey),signal);
   const remaining=Math.min(account.plan_searches_left,account.total_searches_left);
   if(account.plan_monthly_price!==0||account.extra_credits!==0||!Number.isSafeInteger(remaining)||remaining<2)return false;
   // Must reserve atomically across all instances and other SerpAPI consumers.
   return (await reserveFreeSearches({count:2,remaining}))===true;
  })();
 }
 const search=async(topic,signal,engine)=>{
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
