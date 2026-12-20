import { createServer } from 'node:http';

// Private Unix socket only. Callers must be authorized by OS file permissions.
export function gateway(engines, {maxBytes=16384, maxChars=65536, timeoutMs=90000}={}) {
  if(!engines?.text)throw Error('TEXT_ENGINE_REQUIRED');
  let busy=false, model, modelAt=0;
  const server=createServer({requestTimeout:10000,headersTimeout:10000,connectionsCheckingInterval:1000}, async(req,res)=>{
    const json=(status,obj)=>{if(!res.destroyed&&!res.writableEnded)res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(obj));};
    if(req.headers.origin||req.headers['sec-fetch-site']) return json(403,{error:'BROWSER_ACCESS_DENIED'});
    if(req.method==='GET'&&req.url==='/health') return json(200,{status:'ready',busy,version:2,modes:['text','web','visual'].filter(k=>!!engines[k]),externalFallback:false});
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
      if(!body||Array.isArray(body)||typeof body.prompt!=='string'||!body.prompt.trim()||Object.keys(body).some(k=>!['prompt','mode','publicSearch'].includes(k)))return json(400,{error:'INVALID_PROMPT'});
      const mode=body.mode??'text';
      if(!['text','web','visual'].includes(mode))return json(400,{error:'INVALID_MODE'});
      if(mode!=='text'&&body.publicSearch!==true)return json(403,{error:'PUBLIC_SEARCH_CONSENT_REQUIRED'});
      if(mode==='text'&&body.publicSearch!==undefined&&body.publicSearch!==false)return json(400,{error:'INVALID_SEARCH_POLICY'});
      const sdk=engines[mode];
      if(!sdk)return json(503,{error:'MODE_UNAVAILABLE'});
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
      let chars=0,ttft=null,assembled='';
      const start=performance.now();
      const send=obj=>{ctrl.signal.throwIfAborted();if(res.destroyed||res.writableLength>262144){ctrl.abort();throw Error('Stream closed or backpressure');}res.write(JSON.stringify(obj)+'\n');};
      const result=await sdk.streamResponse({model,input:body.prompt,signal:ctrl.signal,onDelta(delta){
        if(typeof delta!=='string')throw Error('Invalid delta');
        assembled+=delta;chars+=delta.length;if(chars>maxChars){ctrl.abort();throw Error('Output limit');}
        if(delta.length&&ttft===null)ttft=Math.round(performance.now()-start);
        send({type:'delta',text:delta});
      }});
      if(assembled!==result.text||!assembled.trim()||ttft===null)throw Error('Stream incomplete');
      const evidence=normalizeEvidence(mode,result);
      send({type:'evidence',...evidence});
      send({type:'done',chars,mode,answerReady:true,searchStatus:evidence.searchStatus,mediaStatus:evidence.mediaStatus,ttft_ms:ttft,total_ms:Math.round(performance.now()-start)});res.end();
    }catch{
      if(!res.headersSent)json(502,{error:'STREAM_HOLD'});
      else if(!res.destroyed&&!res.writableEnded)res.end(JSON.stringify({type:'error',code:'STREAM_HOLD'})+'\n');
    }finally{clearTimeout(timer);res.off('close',disconnected);busy=false;}
  });
  server.maxConnections=8;server.keepAliveTimeout=1000;return server;
}

function publicHttps(value){
  if(typeof value!=='string'||value.length>2048)return null;
  try{
    const u=new URL(value),host=u.hostname.toLowerCase();
    // Do not fetch these URLs server-side. This also excludes obvious local targets.
    if(u.protocol!=='https:'||u.username||u.password||u.port||!host.includes('.')||/^[\d.]+$/.test(host)||host.includes(':')||/\.(local|internal|localhost|test|invalid)$/.test(host))return null;
    return u.href;
  }catch{return null;}
}
export function normalizeEvidence(mode,result){
  if(mode==='text')return {mode,sources:[],media:[],webCalls:0,searchStatus:'not_requested',mediaStatus:'not_requested'};
  const sources=[],media=[],seenSources=new Set(),seenMedia=new Set();
  for(const a of Array.isArray(result.sources)?result.sources.slice(0,50):[]){
    const url=publicHttps(a?.url);
    if(url&&!seenSources.has(url)&&sources.length<12){seenSources.add(url);sources.push({url,title:typeof a.title==='string'?a.title.slice(0,200):''});}
  }
  if(mode==='visual')for(const a of Array.isArray(result.media)?result.media.slice(0,12):[]){
    const image=publicHttps(a?.image),source=publicHttps(a?.source);
    if(image&&source&&!seenMedia.has(image)&&media.length<3){seenMedia.add(image);media.push({image,source,caption:typeof a.caption==='string'?a.caption.slice(0,300):''});}
  }
  const webCalls=Number.isSafeInteger(result.webSearchCalls)&&result.webSearchCalls>0?result.webSearchCalls:0;
  return {mode,sources,media,webCalls,searchStatus:webCalls&&sources.length?'verified_events':'unverified',mediaStatus:mode==='visual'?(media.length?'available':'missing'):'not_requested'};
}
