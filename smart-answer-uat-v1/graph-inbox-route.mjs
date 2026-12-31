// Narrow Microsoft Graph inbox pagination boundary shared by adapter and transport.
// The link must be returned by Graph, never supplied by a browser. Only the same
// signed-in user's well-known Inbox and HTTPS Graph origin are permitted.
const INBOX_PATH=/^\/v1\.0\/me\/mailfolders(?:\/inbox|\('inbox'\)|\(%27inbox%27\))\/messages$/i;
export function isGraphInboxPath(path){return typeof path==='string'&&INBOX_PATH.test(path)}
export function isGraphInboxPage(raw){
 if(typeof raw!=='string'||raw.length>16000||/[\u0000-\u001f\u007f\\#]/.test(raw))return false;
 const q=raw.indexOf('?');if(q<0||q===raw.length-1)return false;
 const route=raw.slice(0,q),prefix='https://graph.microsoft.com';
 if(!route.toLowerCase().startsWith(prefix+'/')||!isGraphInboxPath(route.slice(prefix.length)))return false;
 try{const u=new URL(raw);return u.origin===prefix&&!u.username&&!u.password&&!u.hash&&isGraphInboxPath(u.pathname)}catch{return false}
}
// Fixed categories only. No path, URL, query value, email address, ID or token
// is ever copied to diagnostics.
export function graphInboxLinkShape(raw){
 if(typeof raw!=='string')return 'type=non_string';
 const flags=' oversize='+Number(raw.length>16000)+' query_space='+Number(raw.includes(' '))+' fragment='+Number(raw.includes('#'))+' control='+Number(/[\u0000-\u001f\u007f\\]/.test(raw));
 if(raw.length>20000)return 'type=oversize'+flags;
 try{
  const u=new URL(raw),p=u.pathname.toLowerCase();
  const version=p.startsWith('/v1.0/')?'v1':p.startsWith('/beta/')?'beta':'other';
  const principal=/^\/(?:v1\.0|beta)\/me(?:\/|$)/.test(p)?'me':/^\/(?:v1\.0|beta)\/users(?:\/|\()/.test(p)?'users':'other';
  const folder=p.includes('/mailfolders/')?'slash':p.includes('/mailfolders(')?'odata_key':'other';
  const alias=/\/mailfolders(?:\/inbox|\('inbox'\)|\(%27inbox%27\))\/messages$/.test(p)?'inbox':'other';
  const collection=p.endsWith('/messages')?'messages':'other';
  return 'origin='+(u.origin==='https://graph.microsoft.com'?'graph':'other')+' version='+version+' principal='+principal+' folder='+folder+' alias='+alias+' collection='+collection+' query='+Number(!!u.search)+' credentials='+Number(!!(u.username||u.password))+flags;
 }catch{return 'type=malformed'+flags}
}

// Graph may canonicalize /me and the well-known Inbox into concrete IDs.
// Decode path keys exactly once; disallow delimiters, ambiguous encodings,
// email aliases and dot segments. Never compare provider IDs case-insensitively.
function keyValue(raw){
 try{const s=decodeURIComponent(raw);return /^[A-Za-z0-9_~+=.-]{1,512}$/.test(s)&&s!=='.'&&s!=='..'?s:null}catch{return null}
}
function collectionKey(part,name){
 const m=part.match(new RegExp("^"+name+"\\((?:'|%27)([^']+?)(?:'|%27)\\)$","i"));
 return m?keyValue(m[1]):null;
}
export function graphInboxReference(raw){
 if(typeof raw!=='string'||raw.length>16000||/[\u0000-\u001f\u007f\\#]/.test(raw))return null;
 const q=raw.indexOf('?'),prefix='https://graph.microsoft.com';
 if(q<0||q===raw.length-1||!raw.slice(0,q).toLowerCase().startsWith(prefix+'/'))return null;
 const route=raw.slice(prefix.length,q);
 let u;try{u=new URL(raw)}catch{return null}
 if(u.origin!==prefix||u.username||u.password||u.hash||u.pathname!==route)return null;
 const parts=route.split('/').slice(1);
 if(parts.shift()?.toLowerCase()!=='v1.0'||parts.pop()?.toLowerCase()!=='messages')return null;
 let user=null,folder=null,principal=parts.shift();
 if(principal?.toLowerCase()==='me'){}
 else if(principal?.toLowerCase()==='users'){user=keyValue(parts.shift()??'');if(!user)return null}
 else {user=collectionKey(principal??'','users');if(!user)return null}
 const f=parts.shift();
 if(f?.toLowerCase()==='mailfolders')folder=keyValue(parts.shift()??'');
 else folder=collectionKey(f??'','mailfolders');
 if(!folder||parts.length)return null;
 return {user,folder};
}
export function matchesGraphInboxReference(ref,identity){
 if(!ref||!identity)return false;
 return (ref.user===null||ref.user===identity.user)&&
 (ref.folder.toLowerCase()==='inbox'||ref.folder===identity.folder);
}
