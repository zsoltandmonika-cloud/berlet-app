// Reverse only the exact Hybrid Memory v1 pilot patch. Verify the recovered source
// against the privately retained v25 baseline before any redeployment.
export function unpatchBackend(source){
 const unique=(s,a)=>{const i=s.indexOf(a);if(i<0||s.indexOf(a,i+a.length)>=0)throw Error('Missing/ambiguous rollback anchor: '+a.slice(0,100));return i};
 const prefix="import {buildMemoryContext,canonicalAssistantPreference,approvedAssistantStyle} from './hybrid-memory-context.mjs';\n";
 if(!source.startsWith(prefix))throw Error('Not the expected pilot source');
 let s=source.slice(prefix.length);
 const start=" const loadHybridKnowledge=async()=>{\n",end="     return medicalEvidence||!hybridPilot?kb:buildMemoryContext({...kb,question,history,medical:false});";
 const i=unique(s,start),j=unique(s,end),k=unique(s," const stream=new ReadableStream({start(s){");
 if(!(i<j&&j<k))throw Error('Unexpected rollback order');
 const read=s.slice(i+start.length,j);
 s=s.slice(0,i)+s.slice(k);
 const swap=(a,b)=>{unique(s,a);s=s.replace(a,b)};
 swap("     const kb=(earlyKnowledge?await earlyKnowledge:null)||await loadHybridKnowledge();\n",read);
 swap("     if(hybridPilot&&!medicalEvidence)baseAnswer.instructions+=' A memória csak relevancia szerint válogatott részhalmaz: a kihagyott rekordok nem hiányzó tények, a korábbi állapotot ne kezeld élő adatként.';\n","");
 swap(" const hybridPilot=data.hybridMemoryPilot===true;\n let privateMode=!!medicalEvidence||(hybridPilot&&!!canonicalAssistantPreference(question))||stricterPrivate(question)"," let privateMode=!!medicalEvidence||stricterPrivate(question)");
 swap("\n     const approvedStyleText=await approvedStyle;\n     if(approvedStyleText)baseAnswer.instructions+=' A felhasználó jóváhagyott, nem érzékeny válaszadási preferenciái; az aktuális kérés és a szakmai biztonság elsőbbséget élvez: '+approvedStyleText;","");
 swap("\n       if(approvedStyleText)base.instructions+=' A felhasználó jóváhagyott alapértelmezett válaszadási preferenciái; az aktuális kérés és szakmai biztonság elsőbbséget élvez: '+approvedStyleText;","");
 if(s.includes('hybridPilot')||s.includes('approvedStyleText')||s.includes('hybrid-memory-context.mjs'))throw Error('Rollback left pilot code');
 return s;
}
