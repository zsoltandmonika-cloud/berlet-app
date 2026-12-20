// UI-only V2 transport adapter. No endpoint, credentials, network call, or activation.
// Receives an already-authorized Response; test fixtures use in-memory streams.
const modes=['text','web','visual'];
function link(value){
  if(typeof value!=='string'||value.length>2048)return null;
  try{
    const u=new URL(value),host=u.hostname.toLowerCase().replace(/\.$/,'');
    if(u.protocol!=='https:'||u.username||u.password||u.port||!host.includes('.')||/^[\d.]+$/.test(host)||host.includes(':')||/\.(local|internal|localhost|test|invalid)$/.test(host))return null;
    return u.href;
  }catch{return null;}
}
function normalize(event,mode){
  if(event.mode!==mode||!Array.isArray(event.sources)||!Array.isArray(event.media)||!Number.isSafeInteger(event.webCalls)||event.webCalls<0)throw Error('INVALID_EVIDENCE');
  if(event.sources.length>12||event.media.length>3)throw Error('EVIDENCE_LIMIT');
  const sources=[],media=[],seen=new Set(),pictures=new Set();
  for(const s of event.sources){
    const url=link(s?.url);
    if(url&&!seen.has(url)){seen.add(url);sources.push({url,title:typeof s.title==='string'?s.title.slice(0,200):''});}
  }
  for(const m of event.media){
    const image=link(m?.image),source=link(m?.source);
    if(image&&source&&!pictures.has(image)){pictures.add(image);media.push({image,source,caption:typeof m.caption==='string'?m.caption.slice(0,300):''});}
  }
  if(mode==='text'&&(event.sources.length||event.media.length||event.webCalls!==0))throw Error('PRIVATE_MODE_EVIDENCE');
  if(mode==='web'&&event.media.length)throw Error('UNEXPECTED_MEDIA');
  const searchStatus=mode==='text'?'not_requested':event.webCalls&&sources.length?'verified_events':'unverified';
  const mediaStatus=mode==='visual'?(media.length?'available':'missing'):'not_requested';
  if(event.searchStatus!==searchStatus||event.mediaStatus!==mediaStatus)throw Error('EVIDENCE_MISMATCH');
  return {sources,media,webCalls:event.webCalls,searchStatus,mediaStatus};
}
export async function nativeUnifiedResponse(response,{mode='text',signal,onPreview=()=>{},maxChars=65536}={}){
  if(!modes.includes(mode)||!Number.isSafeInteger(maxChars)||maxChars<1||maxChars>65536)throw Error('INVALID_OPTIONS');
  if(!response?.ok||!response.body||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-ndjson')throw Error('NATIVE_STREAM_UNAVAILABLE');
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let buffer='',answer='',done=null,evidence=null,bytes=0,frames=0;
  const abort=()=>{void reader.cancel().catch(()=>{});};
  signal?.addEventListener('abort',abort,{once:true});
  function frame(line){
    if(!line.trim())return;
    if(done||++frames>65540||line.length>262144)throw Error('INVALID_FRAME');
    const event=JSON.parse(line);
    if(event?.type==='delta'&&typeof event.text==='string'&&!evidence){
      answer+=event.text;
      if(answer.length>maxChars)throw Error('ANSWER_LIMIT');
      if(event.text)onPreview(answer);
      return;
    }
    if(event?.type==='evidence'&&!evidence){evidence=normalize(event,mode);return;}
    if(event?.type==='done'&&evidence&&event.mode===mode&&event.answerReady===true&&event.chars===answer.length&&answer.trim()&&event.searchStatus===evidence.searchStatus&&event.mediaStatus===evidence.mediaStatus&&Number.isFinite(event.ttft_ms)&&Number.isFinite(event.total_ms)&&event.ttft_ms>=0&&event.total_ms>=event.ttft_ms){
      done={ttft_ms:event.ttft_ms,total_ms:event.total_ms};return;
    }
    throw Error('NATIVE_STREAM_INCOMPLETE');
  }
  try{
    while(true){
      signal?.throwIfAborted();
      const chunk=await reader.read();
      signal?.throwIfAborted();
      bytes+=chunk.value?.byteLength??0;
      if(bytes>2097152)throw Error('STREAM_LIMIT');
      buffer+=chunk.done?decoder.decode():decoder.decode(chunk.value,{stream:true});
      let n;
      while((n=buffer.indexOf('\n'))>=0){frame(buffer.slice(0,n));buffer=buffer.slice(n+1);}
      if(buffer.length>262144)throw Error('FRAME_LIMIT');
      if(chunk.done){if(buffer.trim())frame(buffer);break;}
    }
    if(!done)throw Error('NATIVE_STREAM_INCOMPLETE');
    return {answer,engine:'Native Unified V2 pilot',validation:'partial',privateMode:mode==='text',mode,...evidence,nativeTiming:done};
  }finally{signal?.removeEventListener('abort',abort);try{await reader.cancel();}catch{}reader.releaseLock();}
}
