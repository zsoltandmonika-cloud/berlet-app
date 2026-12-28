import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composePayload} from './mail-compose.mjs';
test('legacy payload remains identical and full compose carries BCC and file bytes',()=>{
 const a={action:'send',to:'one@example.com',cc:'two@example.com',bcc:'hidden@example.com',subject:'Fixture',body:'Hello',attachments:[{name:'test.pdf',size:3,contentBytes:'YWJj'}]};
 assert.deepEqual(composePayload(a),{action:'send',confirmed:true,to:['one@example.com'],cc:['two@example.com'],subject:'Fixture',body:'Hello'});
 const b=composePayload({...a,fullCompose:true});assert.deepEqual(b.bcc,['hidden@example.com']);assert.deepEqual(b.attachments,a.attachments);
 assert.throws(()=>composePayload({...a,bcc:'bad',fullCompose:true}),/invalid_mail_recipient/);
});

test('reply and forward carry explicit new attachments only in full compose',()=>{
 const attachments=[{name:'fixture.pdf',size:3,contentBytes:'YWJj'}],reply={action:'reply',messageId:'abc123',provider:'gmail',body:'Reply',attachments};
 assert.equal(composePayload(reply).attachments,undefined);
 assert.deepEqual(composePayload({...reply,fullCompose:true}).attachments,attachments);
 assert.deepEqual(composePayload({...reply,action:'forward',to:'a@example.com',fullCompose:true}).attachments,attachments);
});

test('draft payload may omit recipients and body without weakening send validation',()=>{
 const a={action:'send',fullCompose:true,draft:true,to:'',subject:'Draft fixture',body:''};
 assert.deepEqual(composePayload(a),{action:'draft-create',confirmed:true,to:[],cc:[],bcc:[],subject:'Draft fixture',body:'',attachments:[]});
 assert.throws(()=>composePayload({...a,draft:false}),/invalid_mail_action/);
});
