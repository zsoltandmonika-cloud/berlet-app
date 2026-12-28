import {buildGmailRelated,encodeGmailRelated} from './gmail-related.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildMailAction} from './mail-write.mjs';
import {buildGmailSend,encodeGmailMime} from './gmail-write.mjs';
import {validateOutboundFiles,MAIL_FILE_MAX} from './mail-outbound-files.mjs';
const a={action:'send',confirmed:true,expectedSender:'sender@example.com',to:['to@example.com'],cc:['cc@example.com'],bcc:['hidden@example.com'],subject:'Fixture',body:'Hello',attachments:[{name:'árvíz.pdf',size:3,contentBytes:'YWJj'},{name:'file.txt',size:2,contentBytes:'eHk='}]};
test('Graph sends actual bytes and BCC, only on explicit full-compose path',()=>{
 assert.throws(()=>buildMailAction(a),/invalid_mail_action/);
 const m=buildMailAction(a,{fullCompose:true}).body.message;
 assert.deepEqual(m.bccRecipients,[{emailAddress:{address:'hidden@example.com'}}]);
 assert.equal(m.attachments.length,2);assert.equal(m.attachments[0].contentBytes,'YWJj');assert.equal(m.attachments[0]['@odata.type'],'#microsoft.graph.fileAttachment');
});
test('Gmail MIME has binary files and Unicode filename, Bcc',()=>{
 assert.throws(()=>buildGmailSend(a),/invalid_mail_action/);
 const wire=Buffer.from(encodeGmailMime(a,{fullCompose:true}),'base64url').toString('utf8');
 assert.match(wire,/Bcc: hidden@example.com\r\n/);assert.match(wire,/multipart\/mixed/);assert.ok(wire.includes("filename*0*=UTF-8''%C3%A1rv%C3%ADz.pdf"));assert.ok(wire.includes('\r\nYWJj\r\n'));assert.ok(wire.includes('\r\neHk=\r\n'));
});
test('reject unsafe names, reference links, invalid bytes and aggregate limit',()=>{
 for(const patch of [{name:'../x'},{contentBytes:'AAAA='},{size:2},{url:'https://example.com'},{name:'a\r\nBcc:x'}])assert.throws(()=>validateOutboundFiles([{...a.attachments[0],...patch}]),/invalid_mail_attachment/);
 assert.throws(()=>validateOutboundFiles([{...a.attachments[0],size:MAIL_FILE_MAX+1}]),/attachment_too_large/);
});

test('related attachments preserve Gmail threading and original forwarded .eml',()=>{
 const file={name:'fixture.pdf',size:3,contentBytes:'YWJj'};
 const reply={action:'reply',confirmed:true,expectedSender:'sender@example.com',messageId:'abc123',expectedReplyTo:['to@example.com'],body:'Reply',attachments:[file]};
 assert.throws(()=>buildGmailRelated(reply),/invalid_mail_action/);
 const source={subject:'Original',threadId:'def123',parent:'<a@example.com>',references:['<a@example.com>']};
 const out=encodeGmailRelated(buildGmailRelated(reply,{fullCompose:true}),source);
 const wire=Buffer.from(out.raw,'base64url').toString('utf8');
 assert.equal(out.threadId,'def123');assert.match(wire,/In-Reply-To: <a@example.com>/);assert.match(wire,/multipart\/mixed/);assert.ok(wire.includes('\r\nYWJj\r\n'));
 const f={action:'forward',confirmed:true,expectedSender:'sender@example.com',messageId:'abc123',to:['to@example.com'],body:'Forward',attachments:[file]};
 const forwarded=Buffer.from(encodeGmailRelated(buildGmailRelated(f,{fullCompose:true}),source,Buffer.from('original message')).raw,'base64url').toString('utf8');
 assert.ok(forwarded.includes('forwarded-message.eml'));assert.ok(forwarded.includes('\r\nYWJj\r\n'));
});
test('Graph related file operation gated, preserves provider reply/forward payloads',()=>{
 const f={action:'forward',confirmed:true,expectedSender:'sender@example.com',messageId:'abc123',folder:'inbox',to:['to@example.com'],body:'Forward',attachments:[{name:'fixture.pdf',size:3,contentBytes:'YWJj'}]};
 assert.throws(()=>buildMailAction(f),/invalid_mail_action/);
 const op=buildMailAction(f,{fullCompose:true});assert.match(op.path,/\/forward$/);assert.equal(op.relatedFiles[0].contentBytes,'YWJj');assert.equal(op.body.comment,'Forward');
});
