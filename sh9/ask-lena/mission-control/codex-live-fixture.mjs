// Owner-local Codex app-server pilot. Uses the same approved app registration.
// No public endpoint, credential output, production writes, model-generated code execution,
// or ordinary API-key fallback. One real turn, then deterministic regression verification.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {homedir,tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createWorkflow,transition} from './workflow-state.mjs';
import {deriveMonitoring} from './mission-monitor.mjs';

const types=['start','begin_test','test_pass','pause','resume','begin_test','test_pass'];
const fields=['elapsedMs','waitingMs','developmentMs','testingMs','pausedMs','activeMs','completedMilestones'];
export function verify(fixture,step=0){
 if(!fixture||Object.keys(fixture).sort().join(',')!=='events,expected'||!Array.isArray(fixture.events)||fixture.events.length!==types.length)throw Error('FIXTURE_SHAPE');
 const config={id:'codex-regression-pilot',milestoneIds:['one','two'],createdAt:0};
 let state=createWorkflow(config);
 for(const [i,e] of fixture.events.entries()){
  if(!e||Object.keys(e).sort().join(',')!=='at,type'||e.type!==types[i]||!Number.isSafeInteger(e.at)||e.at<=state.updatedAt||e.at>60000)throw Error('FIXTURE_EVENT_INVALID');
  if(step===1&&(e.at<1000||e.at>10000)||step===2&&(e.at<20000||e.at>50000))throw Error('FIXTURE_RANGE');
  state=transition(state,{id:'event-'+i,type:e.type,at:e.at,expectedVersion:state.version});
 }
 const report=deriveMonitoring(config,state.events,state.updatedAt);
 if(state.status!=='completed'||report.progressPercent!==100||report.completedMilestones!==2||report.pausedMs<=0||report.testingMs<=0)throw Error('FIXTURE_COVERAGE');
 if(!fixture.expected||Object.keys(fixture.expected).sort().join(',')!==[...fields].sort().join(','))throw Error('FIXTURE_EXPECTED_SHAPE');
 for(const k of fields)if(!Number.isSafeInteger(fixture.expected[k])||fixture.expected[k]!==report[k])throw Error('FIXTURE_ASSERTION_FAILED');
 return report;
}
function selftest(){
 const fixture={events:types.map((type,i)=>({type,at:[100,400,500,600,800,1000,1200][i]})),expected:{elapsedMs:1200,waitingMs:100,developmentMs:600,testingMs:300,pausedMs:200,activeMs:900,completedMilestones:2}};
 verify(fixture);let rejected=false;try{verify({...fixture,expected:{...fixture.expected,activeMs:901}})}catch{rejected=true}
 if(!rejected)throw Error('SELFTEST_FAIL');
 console.log('FIXTURE_VERIFIER_SELFTEST=PASS');
}
const schema={type:'object',additionalProperties:false,required:['events','expected'],properties:{
 events:{type:'array',items:{type:'object',additionalProperties:false,required:['type','at'],properties:{type:{type:'string',enum:[...new Set(types)]},at:{type:'integer'}}}},
 expected:{type:'object',additionalProperties:false,required:fields,properties:Object.fromEntries(fields.map(k=>[k,{type:'integer'}]))}
}};
const prompt='Create a real regression-test fixture for the SHO Mission Control workflow timing reducer. Return only JSON matching the provided schema. Do not use any tools, files or commands. The mission starts in queued state at time 0, with two milestones. Generate seven strictly increasing integer timestamps, all from 1 to 60000 ms, for events in this exact order: '+types.join(', ')+'. Calculate elapsedMs, waitingMs (queued interval), developmentMs (running intervals), testingMs, pausedMs, activeMs (development plus testing), completedMilestones. The second test_pass completes the mission. Your generated fixture will be checked against the existing independent reducer. Do not copy a canned fixture.';
function codexTurn({binary,token,model,cwd,home,preflight=false,taskPrompt=prompt}){
 return new Promise((ok,no)=>{
  const args=['app-server','--listen','stdio://',
   '-c','model_provider="openai_chatgpt_plan"',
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
  const timer=setTimeout(()=>finish(Error('CODEX_TIMEOUT_'+stage)),150000);
  function finish(error,value){
   if(done)return;done=true;clearTimeout(timer);reader.close();try{proc.stdin.end()}catch{}try{proc.kill()}catch{}
   if(error)no(error);else ok(value);
  }
  function send(value){if(!done)proc.stdin.write(JSON.stringify(value)+'\n')}
  proc.on('error',()=>finish(Error('CODEX_PROCESS_UNAVAILABLE')));
  proc.on('exit',()=>finish(Error('CODEX_EXIT_'+stage)));
  proc.stdin.on('error',()=>finish(Error('CODEX_TRANSPORT_FAILED')));
  reader.on('line',line=>{
   try{
    if(++count>20000||line.length>1024*1024)throw Error('CODEX_PROTOCOL_LIMIT');
    const m=JSON.parse(line);
    if(m.method&&m.id!==undefined)throw Error('UNEXPECTED_SERVER_REQUEST');
    if(m.id!==undefined&&m.error){
     const message=typeof m.error.message==='string'?m.error.message:'';
     const category=/sandbox|permission|readOnly\.access/i.test(message)?'PERMISSION_POLICY':/schema|deserialize|invalid params|unknown field/i.test(message)?'SCHEMA':/model/i.test(message)?'MODEL':/auth|unauthorized|401|403/i.test(message)?'AUTH':/credit|billing|quota|rate limit/i.test(message)?'USAGE_LIMIT':'OTHER';
     console.error('RPC_STAGE='+stage+' RPC_CODE='+(Number.isInteger(m.error.code)?m.error.code:'UNKNOWN')+' RPC_CATEGORY='+category);
     // Only show the bounded diagnostic message when no actual OAuth token was supplied.
     if(preflight){const safe=message.replaceAll(home,'[ISOLATED_HOME]').replaceAll(cwd,'[ISOLATED_WORKSPACE]').replace(/[^\x20-\x7e]/g,' ').slice(0,600);console.error('PREFLIGHT_DETAIL='+safe)}
     throw Error('CODEX_RPC_FAILED_'+stage);
    }
    if(m.id===1&&stage==='INITIALIZE'){
     if(!m.result)throw Error('CODEX_INITIALIZE_FAILED');
     stage='THREAD';send({method:'initialized',params:{}});
     send({id:2,method:'thread/start',params:{model,cwd,approvalPolicy:'never',ephemeral:true,
      // Codex 0.179 explicit isolation requires Some([]), not omitted environments.
      permissions:'fixture-only',environments:[],selectedCapabilityRoots:[],isolatedDynamicTools:true,dynamicTools:[],
      baseInstructions:'Generate regression fixture JSON only. No tools or filesystem operations.',
      developerInstructions:'Return the requested JSON data only. Do not execute anything.'}});
    }else if(m.id===2&&stage==='THREAD'){
     threadId=m.result?.thread?.id;if(typeof threadId!=='string')throw Error('CODEX_THREAD_INVALID');
     if(m.result?.activePermissionProfile?.id!=='fixture-only'||m.result?.isolatedDynamicTools!==true||m.result?.approvalPolicy!=='never'||m.result?.modelProvider!=='openai_chatgpt_plan')throw Error('CODEX_POLICY_NOT_CONFIRMED');
     console.log('CODEX_PERMISSION_PROFILE=VERIFIED ISOLATED_TOOLS=YES');
     if(preflight){finish(null,'PREFLIGHT_OK');return}
     stage='TURN';send({id:3,method:'turn/start',params:{threadId,
      input:[{type:'text',text:taskPrompt}],outputSchema:schema}});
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
    }else if(m.method==='error'){throw Error('CODEX_TURN_ERROR')}
   }catch(e){finish(Error(typeof e?.message==='string'&&/^[A-Z_]{1,80}$/.test(e.message)?e.message:'CODEX_PROTOCOL_HOLD'))}
  });
  send({id:1,method:'initialize',params:{clientInfo:{name:'sho-native-bridge-local-test',title:'SHO Native Bridge Local Test',version:'0.1.0'},capabilities:{experimentalApi:true}}});
 });
}
async function live(step=0,outputDirectory=null){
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
 const model=(models.find(x=>x.slug==='gpt-6.2-sol')??models.find(x=>x.slug==='gpt-6.3-astra')??models.find(x=>x.slug==='gpt-6.2')??models[0])?.slug;
 if(typeof model!=='string'||!model)throw Error('NO_ELIGIBLE_MODEL');
 // Official SIWC app-server handoff: read this application's own selected registration.
 // Credential stays in memory and is passed only to the local app-server child.
 const store=new ConnectionStore(storageDir,encryption);
 const token=await store.withLock(async()=>{
  const state=await store.read();const p=state?.profiles.find(x=>x.id===state.activeProfileId);
  if(p?.status!=='connected'||!p.scopes?.includes('chatgpt.tokens.use.direct')||p.pendingRefresh||typeof p.credentials?.accessToken!=='string'||p.credentials.expiresAt<Date.now()+180000)throw Error('CURRENT_TOKEN_NOT_READY');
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
 const start=performance.now();console.log('PLAN_SHARING=ENABLED CODEX_TURN=START');
 try{
  // No inference is sent by this preflight: thread/start only, with a non-credential placeholder.
  await codexTurn({binary:join(home,'.local/node/bin/codex'),token:'sho-preflight-placeholder-not-a-credential',model,cwd,home:preflightHome,preflight:true});
  console.log('CODEX_LOCAL_PREFLIGHT=PASS');
  const taskPrompt=prompt+(step===1?' All seven timestamps must be between 1000 and 10000 inclusive.':step===2?' All seven timestamps must be between 20000 and 50000 inclusive.':'');
  const answer=await codexTurn({binary:join(home,'.local/node/bin/codex'),token,model,cwd,home:privateHome,taskPrompt});
  const fixture=JSON.parse(answer);verify(fixture,step);
  const bytes=JSON.stringify(fixture,null,2)+'\n';
  const output=outputDirectory??await mkdtemp(join(home,'sho-mc-live-evidence.'));
  await writeFile(join(output,'regression-fixture.json'),bytes,{mode:0o600,flag:'wx'});
  console.log('CODEX_TURN=PASS REAL_REGRESSION_FIXTURE=PASS DURATION_MS='+Math.round(performance.now()-start));
  console.log('ARTIFACT_SHA256='+createHash('sha256').update(bytes).digest('hex')+' EVIDENCE_DIR='+output);
  console.log('PUBLIC_LISTENER=NO PRODUCTION_WRITES=NO');
 }finally{await rm(work,{recursive:true,force:true})}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)try{
 if(process.argv[2]==='--selftest')selftest();
 else if(process.argv[2]==='--live'){selftest();await live()}
 else if(process.argv[2]==='--worker-step'&&['1','2'].includes(process.argv[3])&&process.argv[4]?.startsWith('/')){selftest();await live(Number(process.argv[3]),process.argv[4])}
 else throw Error('EXPLICIT_MODE_REQUIRED');
}catch(e){
 console.error('CODEX_PILOT=HOLD CODE='+ (typeof e?.message==='string'&&/^[A-Z_]{1,80}$/.test(e.message)?e.message:'CHECK_LOCAL_RUNTIME'));
 process.exitCode=1;
}
