// Live primary-mailbox hierarchy. No browser cursor, hidden folders, or folder delete.
import {graphFolderBase} from '../mail-folders.mjs';
import {MAX_FOLDER_ROWS,validateFolderTreeAction,projectFolderTreeResult,normalizeProviderFolder} from '../outlook-folder-tree-model.mjs';
const ROOT='https://graph.microsoft.com/v1.0/me/mailFolders';
function collection(parent){return parent===null?ROOT:graphFolderBase(parent)+'/childFolders'}
function nextInCollection(raw,base){
 if(typeof raw!=='string'||raw.length>16000||/[\x00-\x1f\x7f\\#]/.test(raw))return false;
 try{const u=new URL(raw),b=new URL(base);return u.origin===b.origin&&!u.username&&!u.password&&!u.hash&&!!u.search&&decodeURIComponent(u.pathname)===decodeURIComponent(b.pathname)}catch{return false}
}
export function createOutlookFolderTree({account,authorize,writeEnabled=false,beforeWrite=async()=>{},fetcher=globalThis.fetch,now=Date.now}){
 if(!['outlook','m365'].includes(account?.provider)||typeof authorize!=='function')throw Error('invalid_folder_tree_action');
 return async(input,{signal}={})=>{
  const a=validateFolderTreeAction(input),base=collection(a.parent),create=a.action==='create';
  if(create&&!writeEnabled)throw Error('mail_write_disabled');
  async function request(url,method,body){
   if(signal?.aborted)throw Error('request_aborted');
   const grant=await authorize(create?{requiredScope:'mail.readwrite'}:{});
   if(grant?.accountKey!==account.key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000||create&&!grant.scopes?.includes('mail.readwrite'))throw Error(create?'mail_write_consent_required':'reauthentication_required');
   if(create)await beforeWrite();
   if(signal?.aborted)throw Error('request_aborted');
   let r;try{r=await fetcher(url,{method,headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(create?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',cache:'no-store',credentials:'omit',signal})}catch{throw Error(create?'folder_create_outcome_unknown':'provider_request_failed')}
   if(r.status===401)throw Error('reauthentication_required');
   if(r.status===403)throw Error('provider_permission_denied');
   if(r.status===429)throw Error('provider_rate_limited');
   if(r.status!==(create?201:200))throw Error(create?(r.status>=500||r.ok?'folder_create_outcome_unknown':'mail_action_rejected'):'provider_request_failed');
   try{return await r.json()}catch{throw Error(create?'folder_create_outcome_unknown':'invalid_folder_tree_response')}
  }
  if(create){
   const raw=await request(base,'POST',{displayName:a.name,isHidden:false});
   try{return projectFolderTreeResult(a,{accepted:true,row:normalizeProviderFolder(raw)})}catch{throw Error('folder_create_outcome_unknown')}
  }
  const u=new URL(base);u.searchParams.set('$select','id,displayName,childFolderCount,unreadItemCount,isHidden');u.searchParams.set('$top','100');
  let url=u.href,complete=true;const rows=[],seen=new Set(),pages=new Set();
  for(let i=0;i<20&&url;i++){
   if(pages.has(url)){complete=false;break}pages.add(url);
   const v=await request(url,'GET');if(!Array.isArray(v?.value))throw Error('invalid_folder_tree_response');
   for(const f of v.value){
    if(f?.isHidden===true)continue;
    let row;try{row=normalizeProviderFolder(f)}catch{complete=false;continue}
    if(seen.has(row.folder))continue;
    if(rows.length>=MAX_FOLDER_ROWS){complete=false;break}
    seen.add(row.folder);rows.push(row);
   }
   const next=v['@odata.nextLink'];
   if(next==null){url=null;break}
   if(rows.length>=MAX_FOLDER_ROWS||!nextInCollection(next,base)){complete=false;break}
   url=next;
  }
  if(url)complete=false;
  return projectFolderTreeResult(a,{rows,complete});
 };
}
