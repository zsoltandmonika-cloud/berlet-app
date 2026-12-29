// Offline by default. Run on a trusted host only, with the EXISTING project key.
import {readFile,mkdir,writeFile,open} from 'node:fs/promises';
import {resolve} from 'node:path';
const data=JSON.parse(await readFile(new URL('./rebel-lena-voice-dna-v1.json',import.meta.url),'utf8'));
const args=process.argv.slice(2);
if(args.length===0){console.log(JSON.stringify(data.candidates.map(c=>({id:c.id,...c.request})),null,2));process.exit(0)}
if(args.length!==3||args[0]!=='--create-one'||!data.candidates.some(c=>c.id===args[1])||!args[2])throw Error('Usage: --create-one <candidate-id> <private-receipt-directory>');
const candidate=data.candidates.find(c=>c.id===args[1]);
const key=process.env.OPENAI_API_KEY;if(!key)throw Error('Existing server-side OPENAI_API_KEY required');
const directory=resolve(args[2]);await mkdir(directory,{recursive:true,mode:0o700});
const lock=resolve(directory,candidate.id+'.attempt.json'),result=resolve(directory,candidate.id+'.receipt.json');
const f=await open(lock,'wx',0o600);try{await f.writeFile(JSON.stringify({candidate:candidate.id,startedAt:new Date().toISOString(),state:'attempted'},null,2))}finally{await f.close()}
// A persistent attempt marker prevents blind retries even after an ambiguous response.
const response=await fetch('https://api.openai.com/v1/audio/voices',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(candidate.request),redirect:'error',signal:AbortSignal.timeout(60000)});
if(!response.ok){await response.body?.cancel();throw Error('Voice creation HTTP '+response.status+'; reconcile before retrying; no automatic retry')}
const voice=await response.json();
if(typeof voice.id!=='string'||!voice.id.startsWith('voice_'))throw Error('Unverified creation result; reconcile before retrying');
await writeFile(result,JSON.stringify({candidate:candidate.id,voiceId:voice.id,createdAt:voice.created_at??null,request:candidate.request},null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({candidate:candidate.id,voiceId:voice.id,audioGenerated:false}));
