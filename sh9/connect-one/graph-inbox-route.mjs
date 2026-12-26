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
