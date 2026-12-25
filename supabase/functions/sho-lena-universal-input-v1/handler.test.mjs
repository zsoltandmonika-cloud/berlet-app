import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,normalizeInput,costNano} from './handler.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const f=(name,mime,data)=>({name,mime,data:Buffer.from(data).toString('base64')});
const pdf=f('sample.pdf','application/pdf','%PDF-1.7\nsynthetic');
const jpg=f('photo.jpg','image/jpeg',[255,216,255,1,2,3]);
const txt=f('sample.txt','text/plain','Hello');
const word=f('fixture.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',[80,75,3,4,0]);
const excel=f('fixture.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',[80,75,3,4,0]);
const base={profile:'m',mode:'auto',topic:'luxury',question:'Fixture',attachments:[pdf,jpg]};
const request=(data=base,headers={})=>new Request('https://fixture.invalid',{method:'POST',headers:{origin,authorization:'Bearer fixture','content-type':'application/json',...headers},body:JSON.stringify(data)});
function harness({denied=false,tokenCount=3400,failCount=false,failReserve=false,failAuth=false,unexpectedTool=false}={}){
 const calls=[];
 const handler=createHandler({env:k=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-fixture',SUPABASE_ANON_KEY:'anon-fixture'})[k],fetcher:async(url,options)=>{
 const body=options.body?JSON.parse(options.body):null;calls.push({url,body,options});
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'owner-fixture'},{status:failAuth?401:200});
 if(url.endsWith('/rpc/sho_lena2_server'))return Response.json({denied,ready:true,credential:'provider-fixture'});
 if(url.endsWith('/rpc/sho_lena_ulc_v1_guard')){
   if(body.p_op==='reserve')return Response.json({ok:!failReserve,id:'hold-fixture'});
   return Response.json({ok:true,spent:1000,pilotRemaining:null,budgetLimit:null});
 }
 if(url.endsWith('/responses/input_tokens'))return Response.json({input_tokens:tokenCount},{status:failCount?422:200});
 if(url.endsWith('/responses'))return Response.json({model:body.model,status:'completed',service_tier:'default',usage:{input_tokens:tokenCount,output_tokens:250},output:[{type:'message',content:[{type:'output_text',text:'[M1] fixture'}]},...(unexpectedTool?[{type:'web_search_call'}]:[])]});
 throw Error('unexpected network');
 }});
 return {handler,calls};
}
test('image and document types, original file names not sent to model',()=>{
 for(const a of [pdf,jpg,txt,word,excel,f('sample.csv','text/csv','a,b\n1,2')]){
  const n=normalizeInput({...base,attachments:[a]});assert.equal(n.fileCount,1);
  assert(!JSON.stringify(n.input).includes(a.name));
  assert.equal(n.input[0].content[2].type,a.mime.startsWith('image/')?'input_image':'input_file');
 }
 assert.equal(normalizeInput(base).profile,'monika');
 assert.equal(normalizeInput({...base,profile:'z',mode:'max'}).config.model,'gpt-6.3-astra');
});
test('reject invalid format, extra keys, URLs and oversized payload',()=>{
 for(const data of [{...base,attachments:[]},{...base,attachments:[{...pdf,data:'https://example.invalid/x'}]},{...base,attachments:[{...pdf,name:'x.exe'}]},{...base,attachments:[{...pdf,mime:'image/jpeg'}]},{...base,attachments:[f('fake.pdf','application/pdf','not a PDF')]},{...base,attachments:[{...pdf,file_url:'https://example.invalid'}]},{...base,attachments:[{...pdf,name:'../private.pdf'}]},{...base,history:[]},{...base,profile:'other'},{...base,attachments:[f('big.txt','text/plain','x'.repeat(262145))]}]){
 assert.throws(()=>normalizeInput(data));
 }
});
test('authenticated private generation and cost settlement',async()=>{
 const {handler,calls}=harness();
 const response=await handler(request());assert.equal(response.status,200);
 const d=await response.json();assert.equal(d.privateMode,true);assert.equal(d.webCalls,0);assert.equal(d.attachmentsProcessed,2);assert.equal(d.engine,'Private Universal Input');
 const provider=calls.filter(c=>c.url.startsWith('https://api.openai.com/'));
 assert.equal(provider.length,2);
 const [count,answer]=provider;assert.deepEqual(count.body.input,answer.body.input);assert.equal(count.body.instructions,answer.body.instructions);
 assert.equal(answer.body.store,false);assert.equal(answer.body.tools,undefined);assert.equal(answer.body.truncation,'disabled');
 const ops=calls.filter(c=>c.body?.p_op).map(c=>c.body.p_op);
 assert.deepEqual(ops,['ask','status','reserve','settle','status']);
 const reserve=calls.find(c=>c.body?.p_op==='reserve').body.p_amount;
 const settle=calls.find(c=>c.body?.p_op==='settle').body.p_amount;
 assert.equal(settle,costNano(normalizeInput(base).config,3400,250));assert(reserve>settle);
 assert(!JSON.stringify(d).includes('provider-fixture'));
});
test('reject wrong origin or missing authentication before network',async()=>{
 const {handler,calls}=harness();
 assert.equal((await handler(request(base,{origin:'https://wrong.invalid'}))).status,403);
 assert.equal((await handler(request(base,{authorization:''}))).status,401);
 assert.equal(calls.length,0);
});
test('failed authentication and unauthorized profile never reach provider',async()=>{
 for(const [options,status] of [[{failAuth:true},401],[{denied:true},403]]){
 const {handler,calls}=harness(options);assert.equal((await handler(request())).status,status);assert(!calls.some(c=>c.url.includes('api.openai.com')));
 }
});
test('token count rejection, size limit and reservation rejection never generate',async()=>{
 for(const [options,status] of [[{failCount:true},422],[{tokenCount:120001},413],[{failReserve:true},429]]){
 const {handler,calls}=harness(options);assert.equal((await handler(request())).status,status);assert(!calls.some(c=>c.url.endsWith('/responses')));
 }
});
test('unexpected provider tool activity rejected after settlement',async()=>{
 const {handler,calls}=harness({unexpectedTool:true});
 assert.equal((await handler(request())).status,502);
 assert(calls.some(c=>c.body?.p_op==='settle'));
});
