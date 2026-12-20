// Isolated browser-compatible transport adapter. No endpoint, credentials, or network calls.
// Accepts an already-authorized NDJSON Response. No web evidence or media is fabricated.
export async function nativeTextResponse(response, {signal,onPreview=()=>{},maxChars=65536}={}) {
  if(!response.ok||!response.body||response.headers.get('content-type')?.split(';')[0]!=='application/x-ndjson')throw Error('Native stream unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let buffer='',answer='',done=null;
  const abort=()=>{void reader.cancel().catch(()=>{});};
  signal?.addEventListener('abort',abort,{once:true});
  function frame(line){
    if(!line.trim())return;
    if(done)throw Error('Unexpected event after completion');
    const event=JSON.parse(line);
    if(event.type==='delta'&&typeof event.text==='string'){
      answer+=event.text;
      if(answer.length>maxChars)throw Error('Native answer too large');
      if(event.text)onPreview(answer);
    }else if(event.type==='done'&&event.chars===answer.length&&answer.trim()&&Number.isFinite(event.ttft_ms)&&Number.isFinite(event.total_ms)&&event.ttft_ms>=0&&event.total_ms>=event.ttft_ms){
      done={ttft_ms:event.ttft_ms,total_ms:event.total_ms};
    }else throw Error('Native stream incomplete');
  }
  try{
    while(true){
      signal?.throwIfAborted();
      const chunk=await reader.read();
      signal?.throwIfAborted();
      buffer+=chunk.done?decoder.decode():decoder.decode(chunk.value,{stream:true});
      if(buffer.length>maxChars*8+4096)throw Error('Native event too large');
      let n;
      while((n=buffer.indexOf('\n'))>=0){frame(buffer.slice(0,n));buffer=buffer.slice(n+1);}
      if(chunk.done){if(buffer.trim())frame(buffer);break;}
    }
    if(!done)throw Error('Native stream incomplete');
    return {answer,engine:'Native text pilot',validation:'partial',privateMode:true,media:[],nativeTiming:done};
  }finally{signal?.removeEventListener('abort',abort);try{await reader.cancel();}catch{}reader.releaseLock();}
}
