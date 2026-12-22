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
 const loader=" const loadHybridKnowledge=async()=>{\n"+read+"     return medicalEvidence||!hybridPilot?kb:buildMemoryContext({...kb,question,history,medical:false});\n };\n // Only already-private, explicitly enabled requests may preload.\n const earlyKnowledge=hybridPilot&&privateMode&&!medicalEvidence?loadHybridKnowledge().catch(()=>null):null;\n";
 const replacement="     const kb=(earlyKnowledge?await earlyKnowledge:null)||await loadHybridKnowledge();\n";
 let result=source.slice(0,start)+replacement+source.slice(stop);
 result=result.replace(stream,loader+stream);
 result=result.replace(attach,"     if(hybridPilot&&!medicalEvidence)baseAnswer.instructions+=' A memória csak relevancia szerint válogatott részhalmaz: a kihagyott rekordok nem hiányzó tények, a korábbi állapotot ne kezeld élő adatként.';\n"+attach);
 const privacy=" let privateMode=!!medicalEvidence||stricterPrivate(question)";
 unique(result,privacy);
 result=result.replace(privacy," const hybridPilot=data.hybridMemoryPilot===true;\n let privateMode=!!medicalEvidence||(hybridPilot&&!!canonicalAssistantPreference(question))||stricterPrivate(question)");
 const loadStyle=" const earlyKnowledge=hybridPilot&&privateMode&&!medicalEvidence?loadHybridKnowledge().catch(()=>null):null;";
 unique(result,loadStyle);
 result=result.replace(loadStyle,loadStyle+"\n"+[
  " const approvedStyle=hybridPilot&&!medicalEvidence?(async()=>{try{",
  "  const query=new URLSearchParams({select:'profile_key,record_key,category,summary',profile_key:'eq.'+profile,category:'eq.project',record_key:'in.(pm-sync-lilli-pref-length,pm-sync-lilli-pref-language,pm-sync-lilli-pref-humor,pm-sync-lilli-pref-format)',limit:'8'});",
  "  const rr=await fetch(base+'/rest/v1/sho_shared_knowledge_v1?'+query.toString(),{headers:{authorization:auth,apikey:anon,Accept:'application/json'},signal:timeSignal(1500),redirect:'error',cache:'no-store'});",
  "  return rr.ok?approvedAssistantStyle(await rr.json(),profile):'';",
  " }catch{return ''}})():Promise.resolve('');"
 ].join('\n'));
 const answer="     const baseAnswer=makeLena(question,history,style,sel,notes,route.fresh,privateMode,route.city,profile,personality.core,preferences);";
 unique(result,answer);
 result=result.replace(answer,answer+"\n     const approvedStyleText=await approvedStyle;\n     if(approvedStyleText)baseAnswer.instructions+=' A felhasználó jóváhagyott, nem érzékeny válaszadási preferenciái; az aktuális kérés és a szakmai biztonság elsőbbséget élvez: '+approvedStyleText;");
 const review="       const base=makeLena(question,[],style,sel,notes,route.fresh,false,route.city,profile,personality.core,preferences);";
 unique(result,review);
 result=result.replace(review,review+"\n       if(approvedStyleText)base.instructions+=' A felhasználó jóváhagyott alapértelmezett válaszadási preferenciái; az aktuális kérés és szakmai biztonság elsőbbséget élvez: '+approvedStyleText;");
 return "import {buildMemoryContext,canonicalAssistantPreference,approvedAssistantStyle} from './hybrid-memory-context.mjs';\n"+result;
}
