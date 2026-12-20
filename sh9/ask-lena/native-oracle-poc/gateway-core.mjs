import { createServer } from 'node:http';

// Private Unix socket only. Callers must be authorized by OS file permissions.
export function gateway(sdk, {maxBytes=16384, maxChars=65536, timeoutMs=90000}={}) {
  let busy=false, model, modelAt=0;
  const server=createServer({requestTimeout:10000,headersTimeout:10000,connectionsCheckingInterval:1000}, async(req,res)=>{
    const json=(status,obj)=>{if(!res.destroyed&&!res.writableEnded)res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(obj));};
    if(req.headers.origin||req.headers['sec-fetch-site']) return json(403,{error:'BROWSER_ACCESS_DENIED'});
    if(req.method==='GET'&&req.url==='/health') return json(200,{status:'ready',busy});
    if(req.method!=='POST'||req.url!=='/v1/stream') return json(404,{error:'NOT_FOUND'});
    if(req.headers['content-type']?.split(';')[0].trim()!=='application/json') return json(415,{error:'CONTENT_TYPE'});
    if(busy) return json(429,{error:'BUSY'});
    busy=true;
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),timeoutMs);
    const disconnected=()=>{if(!res.writableEnded)ctrl.abort();};
    res.on('close',disconnected);
    try{
      const chunks=[];let bytes=0;
      for await(const chunk of req){bytes+=chunk.length;if(bytes>maxBytes){json(413,{error:'REQUEST_TOO_LARGE'});return;}chunks.push(chunk);}
      let body;
      try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json(400,{error:'INVALID_JSON'});}
      if(!body||typeof body.prompt!=='string'||!body.prompt.trim()||Object.keys(body).some(k=>k!=='prompt'))return json(400,{error:'INVALID_PROMPT'});
      ctrl.signal.throwIfAborted();
      const session=await sdk.getSession();
      if(session.status!=='connected'||!session.sharing)return json(503,{error:'AUTH_REQUIRED'});
      if(!model||Date.now()-modelAt>300000){
        const models=await sdk.listModels({signal:ctrl.signal});
        model=(models.find(x=>x.slug==='gpt-6.2'||x.slug==='gpt-6-2')??models[0])?.slug;
        modelAt=Date.now();
      }
      if(!model)return json(503,{error:'NO_MODEL'});
      ctrl.signal.throwIfAborted();
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.flushHeaders();
      let chars=0,ttft=null;
      const start=performance.now();
      const send=obj=>{ctrl.signal.throwIfAborted();if(res.destroyed||res.writableLength>262144){ctrl.abort();throw Error('Stream closed or backpressure');}res.write(JSON.stringify(obj)+'\n');};
      const result=await sdk.streamResponse({model,input:body.prompt,signal:ctrl.signal,onDelta(delta){
        chars+=delta.length;if(chars>maxChars){ctrl.abort();throw Error('Output limit');}
        if(delta.length&&ttft===null)ttft=Math.round(performance.now()-start);
        send({type:'delta',text:delta});
      }});
      if(chars!==result.text.length||ttft===null)throw Error('Stream incomplete');
      send({type:'done',chars,ttft_ms:ttft,total_ms:Math.round(performance.now()-start)});res.end();
    }catch{
      if(!res.headersSent)json(502,{error:'STREAM_HOLD'});
      else if(!res.destroyed&&!res.writableEnded)res.end(JSON.stringify({type:'error',code:'STREAM_HOLD'})+'\n');
    }finally{clearTimeout(timer);res.off('close',disconnected);busy=false;}
  });
  server.maxConnections=8;server.keepAliveTimeout=1000;return server;
}
