import {test} from 'node:test';
import assert from 'node:assert/strict';
import {draftFields} from './mail-existing-draft-editor.mjs';
test('draft edit supports empty recipients and body, validates nonempty addresses',()=>{
 assert.deepEqual(draftFields({to:'',cc:'a@example.com; b@example.com',bcc:'',subject:'Fixture',body:''}),{to:[],cc:['a@example.com','b@example.com'],bcc:[],subject:'Fixture',body:''});
 assert.throws(()=>draftFields({to:'invalid',cc:'',bcc:'',subject:'',body:''}),/invalid_mail_recipient/);
});
