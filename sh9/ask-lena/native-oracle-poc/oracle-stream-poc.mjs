// Isolated loopback-only streaming PoC. One fixed synthetic prompt, no paid fallback.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createCredentialEncryption } from './credential-encryption.mjs';

async function main() {
  if (process.platform !== 'linux' || !process.getuid || process.getuid() === 0) throw Error('Run unprivileged');
  const home=homedir();
  const {createChatGPT}=await import(join(home,'sign-in-with-chatgpt-devkit/packages/local/dist/index.js'));
  const credentialEncryption=createCredentialEncryption();
  if (!await credentialEncryption.isAvailable()) throw Error('Encryption unavailable');
  const sdk=createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir:join(home,'.config/sho-runtime/siwc'),credentialEncryption});
  const session=await sdk.getSession();
  if(session.status!=='connected'||!session.sharing)throw Error('Plan sharing unavailable');
  const models=await sdk.listModels({signal:AbortSignal.timeout(60000)});
  const model=models.find(x=>x.slug==='gpt-6.2'||x.slug==='gpt-6-2')??models[0];
  if(!model)throw Error('No eligible model');
  const key=randomBytes(32).toString('hex');
  let used=false;
  const server=createServer(async(req,res)=>{
    if(req.method!=='POST'||req.url!=='/v1/stream'||req.headers.authorization!=='Bearer '+key){res.writeHead(404).end();return;}
    if(used){res.writeHead(409).end();return;}
    used=true;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),90000);
    res.on('close',()=>{if(!res.writableEnded)controller.abort();});
    try{
      // This test accepts no user-supplied request content.
      for await(const chunk of req){if(chunk.length){res.writeHead(400).end();return;}}
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.flushHeaders();
      let chars=0,count=0;
      const send=obj=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(obj)+'\n');};
      const result=await sdk.streamResponse({model:model.slug,input:'Reply with exactly SHO_STREAM_OK and no other text.',signal:controller.signal,onDelta(delta){
        chars+=delta.length; count++;
        if(chars>65536||count>8192){controller.abort();return;}
        send({type:'delta',text:delta});
      }});
      if(controller.signal.aborted)throw Error('Cancelled');
      send({type:'done',chars:result.text.length});
      res.end();
    }catch{
      if(!res.headersSent)res.writeHead(502);
      if(!res.destroyed&&!res.writableEnded)res.end(JSON.stringify({type:'error',code:'STREAM_HOLD'})+'\n');
    }finally{clearTimeout(timer);}
  });
  server.requestTimeout=100000;
  server.headersTimeout=10000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  try{
    const start=performance.now();
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/v1/stream',{method:'POST',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(100000)});
    if(!response.ok||!response.body)throw Error('Local gateway unavailable');
    let pending='',text='',deltas=0,done=false,ttft;
    for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
      pending+=chunk;
      if(pending.length>131072)throw Error('Invalid event');
      let n;
      while((n=pending.indexOf('\n'))>=0){
        const line=pending.slice(0,n);pending=pending.slice(n+1);
        if(!line)continue;
        const event=JSON.parse(line);
        if(done)throw Error('Event after completion');
        if(event.type==='delta'&&typeof event.text==='string'){
          if(event.text.length&&ttft===undefined)ttft=performance.now()-start;
          text+=event.text;deltas++;
        }else if(event.type==='done'&&event.chars===text.length)done=true;
        else throw Error('Invalid event');
      }
    }
    if(pending.trim()||!done||!deltas||ttft===undefined||text.trim()!=='SHO_STREAM_OK')throw Error('Unexpected stream');
    console.log('NATIVE_STREAM=PASS DELTAS='+deltas+' TTFT_MS='+Math.round(ttft)+' TOTAL_MS='+Math.round(performance.now()-start));
    console.log('PLAN_SHARING=ENABLED PUBLIC_LISTENER=NO WEB_SEARCH=NOT_TESTED');
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error('NATIVE_STREAM=HOLD CODE='+(typeof error?.code==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(error.code)?error.code:'CHECK_CONFIGURATION'));process.exitCode=1;});
