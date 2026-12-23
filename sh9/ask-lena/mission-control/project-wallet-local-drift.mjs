// Compare complete immutable Git trees, not the truncated GitHub REST files list.
// This is a candidate-generation gate only; release still requires exact current main.
import {execFileSync} from 'node:child_process';
const sha=/^[a-f0-9]{40}$/;
const fixed=new Set([
 ...['bkk-family-46-manifest-v1.json','bkk-family-46-v1.json','bkk-feed-manifest-v1106.json','bkk-selected-routes-v1106.json'].map(n=>'sh9/smart-travel/lena-native/bkk/data/'+n),
 ...['bkk-catalog-v801.json','bkk-network-v806.json','bkk-routes-v790.json','bkk-timetable-v859.json','bkk-timetable-v1172/manifest.json'].map(n=>'healthhub/guardian/'+n)
]);
const shard=/^healthhub\/guardian\/bkk-timetable-v1172\/days\/\d{4}-\d{2}-\d{2}\/r-[a-f0-9]{64}\.json$/;
export function isGeneratedTransitData(path){return typeof path==='string'&&(fixed.has(path)||shard.test(path))}
export function parseCompleteRawDiff(raw){
 const fields=raw.length?raw.split('\0'):[''];
 if(fields.pop()!==''||fields.length%2)throw Error('LOCAL_DIFF_FORMAT_INVALID');
 const changes=[];
 for(let i=0;i<fields.length;i+=2){
  const m=/^:(\d{6}) (\d{6}) ([a-f0-9]{40}) ([a-f0-9]{40}) ([AMD])$/.exec(fields[i]);
  if(!m)throw Error('LOCAL_DIFF_UNSUPPORTED_CHANGE');
  const [,before,after,oldSha,newSha,status]=m,filename=fields[i+1];
  const zero='0'.repeat(40);
  if(!filename||filename.includes('\n')||filename.includes('\r')||
   (status==='A'?(before!=='000000'||after!=='100644'||oldSha!==zero||newSha===zero):
    status==='D'?(before!=='100644'||after!=='000000'||oldSha===zero||newSha!==zero):
    before!=='100644'||after!=='100644'||oldSha===zero||newSha===zero))throw Error('LOCAL_DIFF_UNSAFE_MODE');
  changes.push({filename,status});
 }
 return changes
}
export function createLocalWalletMainVerifier({repositoryDirectory}){
 if(typeof repositoryDirectory!=='string'||!repositoryDirectory.startsWith('/'))throw Error('LOCAL_PROJECT_REPOSITORY_REQUIRED');
 const env={...process.env};for(const k of Object.keys(env))if(k.startsWith('GIT_'))delete env[k];
 Object.assign(env,{GIT_TERMINAL_PROMPT:'0',GIT_NO_REPLACE_OBJECTS:'1'});
 const git=(args,timeout=30000)=>execFileSync('git',['-C',repositoryDirectory,...args],{env,encoding:'utf8',timeout,maxBuffer:16000000,stdio:['ignore','pipe','pipe']});
 return async(base,head)=>{
  if(!sha.test(base)||!sha.test(head))throw Error('LOCAL_PROJECT_REF_INVALID');
  if(base===head)return true;
  try{
   const url=git(['remote','get-url','origin']).trim();
   if(!['https://github.com/zsoltandmonika-cloud/berlet-app','https://github.com/zsoltandmonika-cloud/berlet-app.git'].includes(url))throw Error('LOCAL_PROJECT_REMOTE_MISMATCH');
   // Fetch only if the immutable head is missing. Never checkout or modify a branch.
   try{git(['cat-file','-e',head+'^{commit}'])}catch{git(['fetch','--no-tags','--no-recurse-submodules','origin','refs/heads/main'],120000)}
   git(['cat-file','-e',base+'^{commit}']);git(['cat-file','-e',head+'^{commit}']);
   git(['merge-base','--is-ancestor',base,head]);
   const changes=parseCompleteRawDiff(git(['diff','--raw','-z','--no-abbrev','--no-renames','--no-ext-diff','--no-textconv',base,head,'--']));
   // Daily content is unrelated to the Wallet candidate. Permit only modifications
   // of the two existing data files, and verify their top-level schema on both refs.
   const dailySchemas={
    'healthhub/data/daily-briefing.json':['schemaVersion','date','generatedAt','headline','sections','sources'],
    'healthhub/data/daily-spark.json':['schemaVersion','date','generatedAt','profiles']
   };
   const dailyCompatible=x=>{
    if(x.status!=='M'||!Object.hasOwn(dailySchemas,x.filename))return false;
    try{
     const read=ref=>JSON.parse(git(['show',ref+':'+x.filename]));
     const a=read(base),b=read(head),keys=dailySchemas[x.filename].slice().sort();
     const valid=v=>v&&typeof v==='object'&&!Array.isArray(v)&&JSON.stringify(Object.keys(v).sort())===JSON.stringify(keys)&&Number.isInteger(v.schemaVersion)&&typeof v.date==='string'&&typeof v.generatedAt==='string'&&(x.filename.endsWith('briefing.json')?typeof v.headline==='string'&&Array.isArray(v.sections)&&Array.isArray(v.sources):v.profiles&&typeof v.profiles==='object'&&!Array.isArray(v.profiles));
     return !!(valid(a)&&valid(b)&&a.schemaVersion===b.schemaVersion);
    }catch{return false}
   };
   const bad=changes.filter(x=>!isGeneratedTransitData(x.filename)&&!dailyCompatible(x));
   console.log('WALLET_MAIN_FULL_DIFF='+JSON.stringify({base,head,files:changes.length,nonTransitFiles:bad.length,firstBlockedPaths:bad.slice(0,8).map(x=>x.filename)}));
   return bad.length===0
  }catch(e){if(/^[A-Z_]{1,100}$/.test(e?.message??''))throw e;throw Error('LOCAL_PROJECT_DIFF_UNVERIFIED')}
 }
}
