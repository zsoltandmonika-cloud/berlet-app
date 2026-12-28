import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOutlookFolderTree} from './outlook-folder-tree.mjs';
import {validMailFolder,validReadableMailFolder,matchesFolderPage,graphFolderBase} from '../mail-folders.mjs';
import {createAccountTransport} from '../account-transport.mjs';
import {accountKey} from '../account-model.mjs';
const now=Date.now(),id='cccccccc-cccc-4ccc-8ccc-cccccccccccc',account={provider:'outlook',profile:'m',id,key:accountKey('m','outlook',id)},parent='id:FolderA=';
const grant={accountKey:account.key,accessToken:'fixture',expiresAt:now+60000,scopes:['mail.readwrite']};
const folder=(id,name,children=0,unread=0)=>({id,displayName:name,childFolderCount:children,unreadItemCount:unread,isHidden:false});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
test('list original folder names, hierarchy, unread and provider pagination',async()=>{
 const calls=[],run=createOutlookFolderTree({account,now:()=>now,authorize:async()=>grant,fetcher:async(url,init)=>{
  calls.push([url,init.method]);return response(calls.length===1?{value:[folder('FolderA=','Pénzügyek',2,5)],'@odata.nextLink':'https://graph.microsoft.com/v1.0/me/mailFolders?$skip=100'}:{value:[folder('FolderB=','Család')]});
 }});
 assert.deepEqual(await run({action:'list',parent:null}),{complete:true,rows:[{folder:parent,name:'Pénzügyek',children:2,unread:5},{folder:'id:FolderB=',name:'Család',children:0,unread:0}]});
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c[1]==='GET'));
 const read=createOutlookFolderTree({account,now:()=>now,authorize:async()=>grant,fetcher:async url=>{assert.ok(url.startsWith(graphFolderBase(parent)+'/childFolders?'));return response({value:[folder('Child=','Számlák',0,3)]})}});
 assert.equal((await read({action:'list',parent})).rows[0].name,'Számlák');
});
test('native create only, no write without explicit confirmation or scope',async()=>{
 const calls=[],run=createOutlookFolderTree({account,writeEnabled:true,now:()=>now,authorize:async({requiredScope})=>{assert.equal(requiredScope,'mail.readwrite');return grant},fetcher:async(url,init)=>{calls.push([url,init.method,JSON.parse(init.body)]);return response(folder('New=','Új mappa'),201)}});
 await assert.rejects(run({action:'create',parent,name:'Új mappa',confirmed:false}),/invalid_folder_tree_action/);
 assert.equal((await run({action:'create',parent,name:'Új mappa',confirmed:true})).accepted,true);
 assert.deepEqual(calls,[[graphFolderBase(parent)+'/childFolders','POST',{displayName:'Új mappa',isHidden:false}]]);
 const denied=createOutlookFolderTree({account,writeEnabled:true,now:()=>now,authorize:async()=>({...grant,scopes:[]}),fetcher:()=>{throw Error('unexpected write')}});
 await assert.rejects(denied({action:'create',parent:null,name:'New',confirmed:true}),/mail_write_consent_required/);
});
test('same mailbox folder route, rejects cross-folder cursor and unsafe identifiers',async()=>{
 assert.equal(validMailFolder(parent),false);assert.equal(validReadableMailFolder(parent),true);assert.equal(validReadableMailFolder('id:../other'),false);
 assert.equal(matchesFolderPage(graphFolderBase(parent)+'/messages?$skip=1',parent),true);
 assert.equal(matchesFolderPage('https://graph.microsoft.com/v1.0/me/mailFolders/Other/messages?$skip=1',parent),false);
 const get=createAccountTransport({account,now:()=>now,authorize:async()=>grant,fetcher:async(url)=>{assert.ok(url.startsWith(graphFolderBase(parent)+'/messages?'));return response({value:[]})}});
 assert.deepEqual((await get.readFolderPage(parent)).data,{value:[]});
});
test('unverified next link is partial, never followed',async()=>{
 let n=0;const run=createOutlookFolderTree({account,now:()=>now,authorize:async()=>grant,fetcher:async()=>{n++;return response({value:[folder('FolderA=','A')],'@odata.nextLink':'https://example.com/unsafe'})}});
 assert.equal((await run({action:'list',parent:null})).complete,false);assert.equal(n,1);
});
