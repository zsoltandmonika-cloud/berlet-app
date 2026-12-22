import test from 'node:test';
import assert from 'node:assert/strict';
import {patchBackend} from './patch-backend.mjs';
const fixture=`
async function handler(){
 const timeSignal=cap=>cap;
 const stream=new ReadableStream({start(s){
    if(privateMode){
     const q=fold(question),named=[];
     let kb={records:[],unavailableProfiles:[]};
     const rr=await fetch(base+'/rest/v1/sho_shared_knowledge_v1?',{headers:{authorization:auth,apikey:anon}});
     if(medicalEvidence)query.set('record_key','in.base');
     kb.status=kb.records.length?'curated':'unavailable';
     tick('shared_kb',{status:kb.status,count:kb.records.length,unavailableProfiles:kb.unavailableProfiles.length});
     baseAnswer.input=JSON.stringify({...JSON.parse(baseAnswer.input),sharedKnowledge:kb});
    }
 }
 });
}
`;
test('preload remains private and existing JWT gate is retained',()=>{
 const x=patchBackend(fixture);
 assert.ok(x.indexOf('const earlyKnowledge=privateMode&&!medicalEvidence')<x.indexOf('const stream=new ReadableStream'));
 assert.ok(x.includes('authorization:auth,apikey:anon'));
 assert.ok(x.includes('return medicalEvidence?kb:buildMemoryContext'));
 assert.ok(x.includes('const kb=(earlyKnowledge?await earlyKnowledge:null)||await loadHybridKnowledge()'));
 assert.equal(x.split('/rest/v1/sho_shared_knowledge_v1?').length,2);
});
test('drift, repeated patch and weakened authorization fail closed',()=>{
 assert.throws(()=>patchBackend(fixture.replace('authorization:auth,apikey:anon','authorization:service,apikey:service')));
 assert.throws(()=>patchBackend(fixture.replace('if(privateMode){','if(true){')));
 assert.throws(()=>patchBackend(patchBackend(fixture)));
 assert.throws(()=>patchBackend(fixture.replace("tick('shared_kb'","tick('renamed'")));
});
