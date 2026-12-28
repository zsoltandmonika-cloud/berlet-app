import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRecipientContacts,G_CONTACT_SCOPE,MS_CONTACT_SCOPE} from './recipient-contacts.mjs';
for(const provider of ['gmail','outlook','m365'])test(provider+' contacts: explicit scope, email/name only, no writes',async()=>{
 const google=provider==='gmail',scope=google?G_CONTACT_SCOPE:MS_CONTACT_SCOPE,now=Date.now(),calls=[],account={provider,key:'fixture'};
 const run=createRecipientContacts({account,enabled:true,now:()=>now,authorize:async({requiredScope})=>{assert.equal(requiredScope,scope);return {accountKey:'fixture',accessToken:'fixture',expiresAt:now+60000,scopes:[scope]}},fetcher:async(url,init)=>{
  calls.push([new URL(url),init.method]);return new Response(JSON.stringify(google?{connections:[{names:[{displayName:'Ágnes'}],emailAddresses:[{value:'a@example.com'}],phoneNumbers:[{value:'secret'}]}],nextPageToken:'next'}:{value:[{displayName:'Ágnes',emailAddresses:[{address:'a@example.com'}],mobilePhone:'secret'}],'@odata.nextLink':'https://example.com/next'}));
 }});
 assert.deepEqual(await run(),{rows:[{email:'a@example.com',name:'Ágnes'}],complete:false});
 assert.equal(calls.length,1);assert.equal(calls[0][1],'GET');assert.equal(calls[0][0].searchParams.get(google?'personFields':'$select'),google?'names,emailAddresses':'displayName,emailAddresses');
 await assert.rejects(createRecipientContacts({account,enabled:true,authorize:async()=>({accountKey:'fixture',scopes:[]})})(),/contacts_consent_required/);
});
