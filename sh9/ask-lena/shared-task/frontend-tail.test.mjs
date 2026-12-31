import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const page=readFileSync(fileURLToPath(new URL('../index.html',import.meta.url)),'utf8');
test('new search and clear cannot abort the previously admitted stream tail',async()=>{
 const submit=page.slice(page.indexOf('form.onsubmit=async e=>{'),page.indexOf(' const attached=',page.indexOf('form.onsubmit=async e=>{')));
 const clear=page.slice(page.indexOf("$('clear').onclick=()=>{if(ulcLiveSearch?.tailPending)"),page.indexOf('clearLilliMemoryConsent();',page.indexOf("$('clear').onclick=()=>{if(ulcLiveSearch?.tailPending)")));
 assert.ok(submit.startsWith('form.onsubmit=async'));assert.ok(clear.startsWith("$('clear').onclick="));
 const form={},button={},messages=[],s={form,$:()=>button,busy:false,ulcLiveSearch:{tailPending:true},msg:v=>messages.push(v),continued:0};
 vm.createContext(s);
 vm.runInContext(submit+'\n continued++;};\n'+clear+'continued++;};',s);
 await form.onsubmit({preventDefault(){}});button.onclick();assert.equal(s.continued,0);assert.equal(messages.length,2);
 s.ulcLiveSearch.tailPending=false;await form.onsubmit({preventDefault(){}});button.onclick();assert.equal(s.continued,2);
});
test('tail pending spans full async stream drain and close',()=>{
 const at=page.indexOf('handedOff=true;search.tailPending=true;');
 const close=page.indexOf('await close();search.tailPending=false;',at);
 assert.ok(at>0&&close>at);
 assert.ok(page.slice(at,close).includes('while(!done)await read()'));
});
