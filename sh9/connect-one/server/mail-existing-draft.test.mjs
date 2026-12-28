import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectEditableDraft,validateDraftAction,createExistingDraftWriter} from './mail-existing-draft.mjs';
import {accountKey} from '../account-model.mjs';
const sender='sender@example.com',id='r-123',msg={id:'abc123',labelIds:['DRAFT'],payload:{mimeType:'text/plain',headers:[{name:'From',value:sender},{name:'To',value:'to@example.com'},{name:'Subject',value:'=?UTF-8?B?w4Fy?='}],body:{data:'SGVsbG8'}}};
test('plain draft projection and complex draft protection',()=>{
 const d=projectEditableDraft('gmail',{id,message:msg},sender);assert.equal(d.body,'Hello');assert.equal(d.subject,'Ár');assert.equal(d.draftId,id);
 assert.throws(()=>projectEditableDraft('gmail',{id,message:{...msg,payload:{...msg.payload,mimeType:'multipart/mixed'}}},sender),/mail_draft_not_editable/);
 assert.throws(()=>validateDraftAction({action:'draft-send',expectedSender:sender,draftId:id,confirmed:false}),/invalid_mail_action/);
});
test('resolve immutable Gmail draft ID, update without creating, stale revision blocks send',async()=>{
 const connection='cccccccc-cccc-4ccc-8ccc-cccccccccccc',account={profile:'z',provider:'gmail',id:connection,key:accountKey('z','gmail',connection)},now=Date.now(),calls=[],scope='https://www.googleapis.com/auth/gmail.modify';
 let live=msg;
 const run=createExistingDraftWriter({account,enabled:true,now:()=>now,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:now+60000,scopes:[scope]}),fetcher:async(url,init)=>{
  calls.push([url,init.method]);let data;
  if(url.endsWith('/profile'))data={emailAddress:sender};
  else if(url.includes('maxResults'))data={drafts:[{id,message:{id:live.id}}]};
  else if(init.method==='PUT'){live={...live,id:'abc124'};data={id,message:live}}
  else if(init.method==='POST')data={id:'abc125',labelIds:['SENT']};
  else data={id,message:live};
  return new Response(JSON.stringify(data),{status:200});
 }});
 const {draft}=await run({action:'draft-read',expectedSender:sender,messageId:'abc123'});
 const update={action:'draft-update',confirmed:true,expectedSender:sender,draftId:id,expectedRevision:draft.revision,to:draft.to,cc:[],bcc:[],subject:'Edited',body:'Hello'};
 await run(update);assert.ok(calls.some(([u,m])=>u.endsWith('/drafts/'+id)&&m==='PUT'));
 await assert.rejects(run({action:'draft-send',confirmed:true,expectedSender:sender,draftId:id,expectedRevision:draft.revision}),/mail_draft_changed/);
 assert.equal(calls.filter(x=>x[1]==='POST').length,0);
 const fresh=(await run({action:'draft-read',expectedSender:sender,messageId:'abc124'})).draft;
 await run({action:'draft-send',confirmed:true,expectedSender:sender,draftId:id,expectedRevision:fresh.revision});
 assert.ok(calls.some(([u,m])=>u.endsWith('/drafts/send')&&m==='POST'));
});
