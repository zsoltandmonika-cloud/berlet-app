import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildMailDraft,createMailDraftWriter} from './mail-draft-write.mjs';
import {accountKey} from '../account-model.mjs';
const a={action:'draft-create',confirmed:true,expectedSender:'sender@example.com',to:[],cc:[],bcc:[],subject:'Draft fixture',body:'',attachments:[{name:'fixture.pdf',size:3,contentBytes:'YWJj'}]};
test('native new draft allows incomplete content, preserves binary attachment; no send endpoint',()=>{
 const graph=buildMailDraft('outlook',a);assert.equal(graph.path,'https://graph.microsoft.com/v1.0/me/messages');assert.equal(graph.scope,'mail.readwrite');assert.equal(graph.body.attachments[0].contentBytes,'YWJj');assert.deepEqual(graph.body.toRecipients,[]);
 const gmail=buildMailDraft('gmail',a);assert.match(gmail.path,/\/drafts$/);assert.match(gmail.scope,/gmail.modify$/);
 const wire=Buffer.from(gmail.body.message.raw,'base64url').toString('utf8');assert.ok(wire.includes('\r\nYWJj\r\n'));assert.ok(!wire.includes('\r\nTo:'));
 assert.throws(()=>buildMailDraft('gmail',{...a,confirmed:false}),/mail_action_confirmation_required/);
 assert.throws(()=>buildMailDraft('outlook',{...a,action:'send'}),/invalid_mail_action/);
});
test('draft write uses verified sender and never sends; missing scope blocks creation',async()=>{
 const id='cccccccc-cccc-4ccc-8ccc-cccccccccccc',account={profile:'z',provider:'gmail',id,key:accountKey('z','gmail',id)};
 const now=Date.now(),calls=[],scope='https://www.googleapis.com/auth/gmail.modify';
 const writer=createMailDraftWriter({account,enabled:true,now:()=>now,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:now+60000,scopes:[scope]}),fetcher:async(url,init)=>{
  calls.push([url,init.method]);return new Response(JSON.stringify(url.endsWith('/profile')?{emailAddress:a.expectedSender}:{id:'r-123',message:{id:'abc123',labelIds:['DRAFT']}}),{status:200});
 }});
 assert.deepEqual(await writer(a),{action:'draft-create',accepted:true,draftId:'r-123'});
 assert.deepEqual(calls.map(x=>x[1]),['GET','POST']);assert.match(calls[1][0],/\/drafts$/);
 await assert.rejects(createMailDraftWriter({account,enabled:true,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:now+60000,scopes:[]})})(a),/mail_write_consent_required/);
});
