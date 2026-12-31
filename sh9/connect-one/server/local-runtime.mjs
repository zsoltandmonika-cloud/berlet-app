// Loopback-only Node runtime adapter. TLS terminates at the separately reviewed private gateway.
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
const MAX=24576,ATTACHMENT_MAX=3*1024*1024;
export function createLocalRuntime({handler,callback,callbackPath='/connect-one/callback',externalOrigin,ready=false,mailWriteEnabled=false}={}){
 const base=new URL(externalOrigin);
 if(base.protocol!=='https:'||base.origin!==externalOrigin||!/^\/connect-one\/[a-zA-Z0-9/_-]+$/.test(callbackPath))throw Error('invalid_runtime_config');
 const simple=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'}});
 const server=createServer({maxHeaderSize:32768,requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
  let response;
  const abort=new AbortController();
  res.on('close',()=>abort.abort());
  try{
   if(typeof req.url!=='string'||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.length>12000)throw Error('invalid_request');
   const url=new URL(req.url,base);
   if(url.origin!==base.origin)throw Error('invalid_request');
   if(req.method==='GET'&&url.pathname==='/connect-one/health'&&!url.search)response=simple(200,{service:'connect-one',mode:ready?(mailWriteEnabled?'mail-write-pilot':'read-only'):'configuration-required',ready});
   else if(!ready)response=simple(503,{error:'configuration_required'});
   else if(req.method==='GET'&&url.pathname===callbackPath)response=await callback();
   else if(!url.pathname.startsWith('/connect-one/v1/'))response=simple(404,{error:'not_found'});
   else if(!['POST','OPTIONS'].includes(req.method))response=simple(405,{error:'method_not_allowed'});
   else{
    const chunks=[];let total=0;const limit=['/connect-one/v1/calendar-attachment','/connect-one/v1/mail-full-send','/connect-one/v1/mail-full-draft'].includes(url.pathname)&&!url.search?ATTACHMENT_MAX:url.pathname==='/connect-one/v1/smart-answer'&&!url.search?65536:MAX;
    for await(const chunk of req){total+=chunk.length;if(total>limit)throw Error('request_too_large');chunks.push(chunk)}
    const headers=new Headers();
    for(const [k,v] of Object.entries(req.headers))if(typeof v==='string'&&['origin','authorization','content-type','content-length'].includes(k))headers.set(k,v);
    response=await handler(new Request(url,{method:req.method,headers,signal:abort.signal,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}));
   }
  }catch{response=simple(400,{error:'invalid_request'})}
  if(res.destroyed)return;
  res.writeHead(response.status,Object.fromEntries(response.headers));
  if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
 });
 return server;
}
export async function listenLocal(server,port=8891){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('invalid_runtime_port');
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.off('error',reject);resolve()})});
 return server;
}
