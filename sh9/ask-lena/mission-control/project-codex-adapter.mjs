// Project-specific isolated Codex adapter. Plan-only, MAX effort, no fallback.
// No execution of returned source in the credential-bearing process.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
// Match only documented provider codes, never infer quota from free-form text.
export function planProviderStopReason(error){
 const mapping={subscription_sharing_usage_limit_exceeded:'PLAN_USAGE_LIMIT_EXCEEDED',subscription_sharing_user_not_eligible:'PLAN_USAGE_NOT_ELIGIBLE',subscription_sharing_usage_unavailable:'PLAN_USAGE_UNAVAILABLE',credit_balance_exhausted:'PLAN_CREDIT_BALANCE_EXHAUSTED'};
 for(const value of [error,error?.error,error?.data,error?.data?.error]){
  if(typeof value?.code==='string'&&Object.hasOwn(mapping,value.code))return mapping[value.code];
 }
 return null;
}
function codexTurn({binary,token,model,cwd,home,preflight=false,taskPrompt='',taskSchema}){
 return new Promise((ok,no)=>{
  const args=['app-server','--listen','stdio://',
   '-c','model_provider="openai_chatgpt_plan"',
   '-c','model_reasoning_effort="max"',
   '-c','model_providers.openai_chatgpt_plan.name="ChatGPT plan"',
   '-c','model_providers.openai_chatgpt_plan.base_url="https://api.openai.com/v1"',
   '-c','model_providers.openai_chatgpt_plan.env_key="ACCESS_TOKEN"',
   '-c','model_providers.openai_chatgpt_plan.wire_api="responses"',
   '-c','model_providers.openai_chatgpt_plan.requires_openai_auth=false',
   '-c','model_providers.openai_chatgpt_plan.supports_websockets=false',
   '-c','shell_environment_policy.inherit="none"',
   '-c','features.shell_tool=false',
   '-c','features.unified_exec=false',
   '-c','features.shell_snapshot=false',
   '-c','features.apps=false',
   '-c','features.plugins=false',
   '-c','features.multi_agent=false',
   '-c','features.goals=false',
   '-c','features.hooks=false',
   '-c','features.tool_search=false',
   '-c','features.request_permissions=false',
   '-c','web_search="disabled"'];
  const proc=spawn(binary,args,{cwd,shell:false,stdio:['pipe','pipe','ignore'],env:{PATH:process.env.PATH,HOME:home,CODEX_HOME:join(home,'.codex'),XDG_CONFIG_HOME:join(home,'.config'),LANG:'C.UTF-8',ACCESS_TOKEN:token}});
  const reader=createInterface({input:proc.stdout,crlfDelay:Infinity});
  let done=false,threadId=null,turnId=null,answer='',count=0,stage='INITIALIZE';
  let timer=setTimeout(()=>finish(Error('CODEX_TIMEOUT_'+stage)),30000);
  let heartbeat=null,largestFrame=0;
  function finish(error,value){
   if(done)return;done=true;clearTimeout(timer);clearInterval(heartbeat);reader.close();try{proc.stdin.end()}catch{}try{proc.kill()}catch{}
   if(error)no(error);else ok(value);
  }
  function send(value){if(!done)proc.stdin.write(JSON.stringify(value)+'\n')}
  proc.on('error',()=>finish(Error('CODEX_PROCESS_UNAVAILABLE')));
  proc.on('exit',()=>finish(Error('CODEX_EXIT_'+stage)));
  proc.stdin.on('error',()=>finish(Error('CODEX_TRANSPORT_FAILED')));
  reader.on('line',line=>{
   try{
    count++;
    const bytes=Buffer.byteLength(line);
    if(bytes>largestFrame)largestFrame=bytes;
    if(count>20000||bytes>1024*1024){
     console.error('CODEX_PROTOCOL_DIAGNOSTIC STAGE='+stage+' FRAMES='+count+' FRAME_BYTES='+bytes+' MAX_FRAME_BYTES='+largestFrame);
     throw Error(count>20000?'CODEX_PROTOCOL_FRAME_COUNT_LIMIT':'CODEX_PROTOCOL_FRAME_SIZE_LIMIT');
    }
    const m=JSON.parse(line);
    if(m.method&&m.id!==undefined)throw Error('UNEXPECTED_SERVER_REQUEST');
    if(m.id!==undefined&&m.error){
     const message=typeof m.error.message==='string'?m.error.message:'';
     const category=/sandbox|permission|readOnly\.access/i.test(message)?'PERMISSION_POLICY':/schema|deserialize|invalid params|unknown field/i.test(message)?'SCHEMA':/model/i.test(message)?'MODEL':/auth|unauthorized|401|403/i.test(message)?'AUTH':/credit|billing|quota|rate limit/i.test(message)?'USAGE_LIMIT':'OTHER';
     console.error('RPC_STAGE='+stage+' RPC_CODE='+(Number.isInteger(m.error.code)?m.error.code:'UNKNOWN')+' RPC_CATEGORY='+category);
     // Only show the bounded diagnostic message when no actual OAuth token was supplied.
     if(preflight){const safe=message.replaceAll(home,'[ISOLATED_HOME]').replaceAll(cwd,'[ISOLATED_WORKSPACE]').replace(/[^\x20-\x7e]/g,' ').slice(0,600);console.error('PREFLIGHT_DETAIL='+safe)}
     throw Error(planProviderStopReason(m.error)??('CODEX_RPC_FAILED_'+stage));
    }
    if(m.id===1&&stage==='INITIALIZE'){
     if(!m.result)throw Error('CODEX_INITIALIZE_FAILED');
     stage='THREAD';send({method:'initialized',params:{}});
     send({id:2,method:'thread/start',params:{model,cwd,approvalPolicy:'never',ephemeral:true,
      // Codex 0.179 explicit isolation requires Some([]), not omitted environments.
      permissions:'fixture-only',environments:[],selectedCapabilityRoots:[],isolatedDynamicTools:true,dynamicTools:[],
      baseInstructions:'Produce the requested source-code candidate as JSON only. No tools or filesystem operations.',
      developerInstructions:'Return only the requested JSON object with source text. Do not execute anything.'}});
    }else if(m.id===2&&stage==='THREAD'){
     threadId=m.result?.thread?.id;if(typeof threadId!=='string')throw Error('CODEX_THREAD_INVALID');
     if(m.result?.activePermissionProfile?.id!=='fixture-only'||m.result?.isolatedDynamicTools!==true||m.result?.approvalPolicy!=='never'||m.result?.modelProvider!=='openai_chatgpt_plan')throw Error('CODEX_POLICY_NOT_CONFIRMED');
     if(m.result?.reasoningEffort!=='max'||m.result?.model!==model)throw Error('CODEX_MAX_NOT_CONFIRMED');
     console.log('CODEX_PERMISSION_PROFILE=VERIFIED ISOLATED_TOOLS=YES MAX=VERIFIED');
     if(preflight){finish(null,'PREFLIGHT_OK');return}
     stage='TURN';clearTimeout(timer);
     const started=Date.now();timer=setTimeout(()=>finish(Error('CODEX_TIMEOUT_'+stage)),600000);
     heartbeat=setInterval(()=>console.log('CODEX_TURN_ACTIVE ELAPSED_S='+Math.floor((Date.now()-started)/1000)+' FRAMES='+count+' MAX_FRAME_BYTES='+largestFrame+' TURN_ACK='+(turnId?'YES':'NO')),30000);
     send({id:3,method:'turn/start',params:{threadId,
      input:[{type:'text',text:taskPrompt}],effort:'max',outputSchema:taskSchema}});
    }else if(m.id===3&&stage==='TURN'){
     turnId=m.result?.turn?.id;if(typeof turnId!=='string')throw Error('CODEX_TURN_INVALID');
    }else if(m.method==='item/started'&&m.params?.threadId===threadId){
     const type=m.params?.item?.type;
     if(['commandExecution','fileChange','mcpToolCall','dynamicToolCall','collabAgentToolCall','webSearch'].includes(type))throw Error('UNEXPECTED_TOOL_USE');
    }else if(m.method==='item/completed'&&m.params?.threadId===threadId&&m.params?.item?.type==='agentMessage'){
     if(typeof m.params.item.text==='string')answer=m.params.item.text;
    }else if(m.method==='turn/completed'&&m.params?.threadId===threadId){
     if(m.params.turn?.status!=='completed'||(turnId&&m.params.turn.id!==turnId)||!answer.trim()||answer.length>16000)throw Error('CODEX_TURN_NOT_COMPLETED');
     finish(null,answer);
    }else if(m.method==='error'){throw Error(planProviderStopReason(m.params?.error??m.params)??'CODEX_TURN_ERROR')}
   }catch(e){finish(Error(typeof e?.message==='string'&&/^[A-Z_]{1,80}$/.test(e.message)?e.message:'CODEX_PROTOCOL_HOLD'))}
  });
  send({id:1,method:'initialize',params:{clientInfo:{name:'sho-native-bridge-local-test',title:'SHO Native Bridge Local Test',version:'0.1.0'},capabilities:{experimentalApi:true}}});
 });
}
export async function generateProjectSource(taskPrompt,{preflightOnly=false}={}){
 if(process.platform!=='linux'||process.getuid()===0)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const home=homedir(),sdk=join(home,'sign-in-with-chatgpt-devkit/packages/local/dist');
 const {createChatGPT}=await import(pathToFileURL(join(sdk,'index.js')));
 const {ConnectionStore}=await import(pathToFileURL(join(sdk,'storage.js')));
 const {createCredentialEncryption}=await import(pathToFileURL(join(home,'sho-native-oracle-poc/credential-encryption.mjs')));
 const encryption=createCredentialEncryption();
 if(!await encryption.isAvailable())throw Error('HOST_ENCRYPTION_UNAVAILABLE');
 const storageDir=join(home,'.config/sho-runtime/siwc');
 const client=createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir,credentialEncryption:encryption});
 const session=await client.getSession();if(session.status!=='connected'||!session.sharing)throw Error('PLAN_AUTH_UNAVAILABLE');
 // Let the official SDK refresh the existing app's own session, under its storage lock.
 const models=await client.listModels({signal:AbortSignal.timeout(60000)});
 const model=models.find(x=>x.slug==='gpt-6.3-astra')?.slug;
 if(typeof model!=='string'||!model)throw Error('NO_ELIGIBLE_MODEL');
 // Official SIWC app-server handoff: read this application's own selected registration.
 // Credential stays in memory and is passed only to the local app-server child.
 const store=new ConnectionStore(storageDir,encryption);
 const token=await store.withLock(async()=>{
  const state=await store.read();const p=state?.profiles.find(x=>x.id===state.activeProfileId);
  if(p?.status!=='connected'||!p.scopes?.includes('chatgpt.tokens.use.direct')||p.pendingRefresh||typeof p.credentials?.accessToken!=='string'||p.credentials.expiresAt<Date.now()+(preflightOnly?180000:660000))throw Error('CURRENT_TOKEN_NOT_READY');
  return p.credentials.accessToken;
 },AbortSignal.timeout(10000));
 const work=await mkdtemp(join(tmpdir(),'sho-mc-codex-'));
 const cwd=join(work,'workspace'),privateHome=join(work,'home'),preflightHome=join(work,'preflight-home');
 await mkdir(cwd,{mode:0o700});await mkdir(privateHome,{mode:0o700});
 await mkdir(join(privateHome,'.codex'),{mode:0o700});
 await mkdir(preflightHome,{mode:0o700});await mkdir(join(preflightHome,'.codex'),{mode:0o700});
 // Version 0.179.0 uses named permission profiles for restricted filesystem reads.
 // Do not fall back to broad read-only or unrestricted execution.
 const config=[
  'default_permissions = "fixture-only"',
  'approval_policy = "never"',
  '[permissions.fixture-only.filesystem]',
  '":minimal" = "read"',
  JSON.stringify(cwd)+' = "read"',
  '[permissions.fixture-only.network]',
  'enabled = false',
  ''
 ].join('\n');
 for(const h of [privateHome,preflightHome])await writeFile(join(h,'.codex','config.toml'),config,{mode:0o600,flag:'wx'});
 const taskSchema={type:'object',additionalProperties:false,required:['source'],properties:{source:{type:'string'}}};
 try{
  // No inference is sent by this preflight: thread/start only, with a non-credential placeholder.
  await codexTurn({binary:join(home,'.local/node/bin/codex'),token:'sho-preflight-placeholder-not-a-credential',model,cwd,home:preflightHome,preflight:true});
  console.log('CODEX_LOCAL_PREFLIGHT=PASS');
  if(preflightOnly)return 'PREFLIGHT_OK';
  const answer=await codexTurn({binary:join(home,'.local/node/bin/codex'),token,model,cwd,home:privateHome,taskPrompt,taskSchema});
  const result=JSON.parse(answer);
  if(!result||Object.keys(result).join(',')!=='source'||typeof result.source!=='string'||(result.source.length<30&&result.source!=='{"version":1,"changes":[]}')||Buffer.byteLength(result.source)>12000||result.source.includes('\0'))throw Error('SOURCE_CANDIDATE_INVALID');
  return result.source;
 }finally{await rm(work,{recursive:true,force:true})}
}
