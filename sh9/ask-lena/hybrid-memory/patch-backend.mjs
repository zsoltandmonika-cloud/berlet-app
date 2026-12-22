// Guarded candidate-only adapter. Apply to a privately retrieved v25 source; never publish that source.
export function patchBackend(source){
 const unique=(s,anchor)=>{const a=s.indexOf(anchor);if(a<0||s.indexOf(anchor,a+anchor.length)>=0)throw Error('Missing or ambiguous anchor: '+anchor.slice(0,100));return a};
 if(source.includes('hybrid-memory-context.mjs'))throw Error('Already patched');
 const first="     const q=fold(question),named=[];";
 const end="     tick('shared_kb',{status:kb.status,count:kb.records.length,unavailableProfiles:kb.unavailableProfiles.length});";
 const start=unique(source,first),stop=unique(source,end);
 const read=source.slice(start,stop);
 for(const a of ["if(privateMode){","/rest/v1/sho_shared_knowledge_v1?","authorization:auth,apikey:anon","medicalEvidence","kb.status=kb.records.length?'curated':'unavailable';"])if(!(a==="if(privateMode){"?source.slice(start-35,start):read).includes(a))throw Error('Unexpected privacy or RLS shape: '+a);
 const attach="     baseAnswer.input=JSON.stringify({...JSON.parse(baseAnswer.input),sharedKnowledge:kb});";
 unique(source,attach);
 const stream=" const stream=new ReadableStream({start(s){";
 unique(source,stream);
 const loader=" const loadHybridKnowledge=async()=>{\n"+read+"     return medicalEvidence?kb:buildMemoryContext({...kb,question,history,medical:false});\n };\n // Only already-private requests may preload. No storage or extra model call.\n const earlyKnowledge=privateMode&&!medicalEvidence?loadHybridKnowledge().catch(()=>null):null;\n";
 const replacement="     const kb=(earlyKnowledge?await earlyKnowledge:null)||await loadHybridKnowledge();\n";
 let result=source.slice(0,start)+replacement+source.slice(stop);
 result=result.replace(stream,loader+stream);
 result=result.replace(attach,"     if(!medicalEvidence)baseAnswer.instructions+=' A memória csak relevancia szerint válogatott részhalmaz: a kihagyott rekordok nem hiányzó tények, a korábbi állapotot ne kezeld élő adatként.';\n"+attach);
 return "import {buildMemoryContext} from './hybrid-memory-context.mjs';\n"+result;
}
