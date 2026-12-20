// Transient, owner-only integration test. No public listener and no persistent service changes.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,cp,readFile,writeFile,rm,chmod,lstat} from 'node:fs/promises';
import {request} from 'node:http';
import assert from 'node:assert/strict';
import {createCredentialEncryption} from '../credential-encryption.mjs';
import {createEngines,selfTest} from './unified-sdk-adapter.mjs';
import {gateway} from './unified-gateway-core.mjs';

async function main(){
  await selfTest();
  if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
  process.umask(0o077);
  const home=homedir(),local=join(home,'sign-in-with-chatgpt-devkit/packages/local');
  const runtime=await mkdtemp('/tmp/sho-unified-gateway-');
  let group,server;
  try{
    const encryption=createCredentialEncryption();
    if(!await encryption.isAvailable())throw Error('ENCRYPTION_HOLD');
    group=await createEngines({
      local:join(local,'dist'),
      async createClient(dir){
        const {createChatGPT}=await import(join(dir,'index.js'));
        return createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir:join(home,'.config/sho-runtime/siwc'),credentialEncryption:encryption});
      },
      async prepareCopy(original,mode,transform){
        const dir=await mkdtemp(join(local,'.sho-unified-gateway-'+mode+'-'));
        try{
          await cp(original,dir,{recursive:true});
          const path=join(dir,'responses.js');
          await writeFile(path,transform(await readFile(path,'utf8')));
          return dir;
        }catch(e){await rm(dir,{recursive:true,force:true});throw e;}
      },
      removeCopy:dir=>rm(dir,{recursive:true,force:true})
    });
    const session=await group.engines.text.getSession();
    if(session.status!=='connected'||!session.sharing)throw Error('AUTH_HOLD');
    const socket=join(runtime,'gateway.sock');
    server=gateway(group.engines,{timeoutMs:120000});
    await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok);});
    await chmod(socket,0o600);
    const info=await lstat(socket);
    assert.ok(info.isSocket()&&(info.mode&0o777)===0o600);
    const call=(body)=>new Promise((resolve,reject)=>{
      const req=request({socketPath:socket,path:body===undefined?'/health':'/v1/stream',method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'}},res=>{
        let data='';
        res.setEncoding('utf8');res.on('data',x=>{data+=x;if(data.length>300000)req.destroy(Error('OUTPUT_LIMIT'));});
        res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,data}));
      });
      req.setTimeout(135000,()=>req.destroy(Error('TIMEOUT')));
      req.on('error',reject);req.end(body===undefined?undefined:JSON.stringify(body));
    });
    const health=await call();
    assert.equal(health.status,200);assert.deepEqual(JSON.parse(health.data).modes,['text','web','visual']);
    assert.equal((await call({prompt:'test',mode:'web'})).status,403);
    console.log('UNIFIED_SOCKET=READY MODE=0600 PUBLIC_TCP=NONE CONSENT_TEST=PASS');
    const cases=[
      {mode:'text',prompt:'Reply exactly SHO_UNIFIED_OK.'},
      {mode:'web',publicSearch:true,prompt:'Use web search to find the official IANA Example Domains page. Answer in one sentence and cite the source.'},
      {mode:'visual',publicSearch:true,prompt:'Search the web for photographs of the Matterhorn in Switzerland. Give one short factual sentence, a source and actual image results if available.'}
    ];
    let partial=false;
    for(const body of cases){
      const response=await call(body);
      assert.equal(response.status,200);
      const events=response.data.trim().split('\n').map(JSON.parse);
      const done=events.at(-1),ev=events.find(e=>e.type==='evidence');
      const answer=events.filter(e=>e.type==='delta').map(e=>e.text).join('');
      assert.ok(answer.trim());assert.equal(done.type,'done');assert.equal(done.answerReady,true);assert.equal(done.chars,answer.length);
      assert.equal(done.mode,body.mode);assert.ok(ev);
      if(body.mode==='text'){
        assert.equal(answer.trim(),'SHO_UNIFIED_OK');assert.equal(ev.sources.length,0);assert.equal(ev.media.length,0);assert.equal(done.searchStatus,'not_requested');
      }else assert.equal(done.searchStatus,'verified_events');
      const missing=body.mode==='visual'&&done.mediaStatus==='missing';
      if(missing)partial=true;
      console.log('GATEWAY_MODE='+body.mode.toUpperCase()+' RESULT='+(missing?'PARTIAL':'PASS')+' ANSWER_READY=1 SOURCES='+ev.sources.length+' IMAGES='+ev.media.length+' TTFT_MS='+done.ttft_ms+' TOTAL_MS='+done.total_ms);
    }
    console.log('UNIFIED_GATEWAY_LIVE='+(partial?'PARTIAL':'PASS')+' EXTERNAL_FALLBACK=OFF PWA=NOT_CONNECTED');
  }finally{
    if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
    if(group)await group.close();
    await rm(runtime,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error('UNIFIED_GATEWAY_LIVE=HOLD CODE='+(typeof e?.message==='string'&&/^[A-Z_]{1,60}$/.test(e.message)?e.message:'CHECK_QA'));process.exitCode=1;});
