// Conservative local Lilli proposal engine. No AI, storage, network, or raw transcript export.
// Input must be an explicitly enabled, authorized current-session user turn.
import {prepareMemoryCandidate} from './context.mjs';
const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const SENSITIVE=/@|https?:\/\/|\b\d{3,}\b|\b(?:jelsz\w*|password|token|secret|credential|taj\w*|iban|bankszaml\w*|lakcim\w*|cimem|gyogyszer\w*|orvos\w*|egeszseg\w*|diagnos\w*|beteg\w*|pulzus\w*|vernyomas\w*|fizetes\w*|penzugy\w*|csalad\w*|feleseg\w*|ferjem|gyerek\w*|monika|zsolt)\b/i;
const RULES=[
 ['memory',/\b(?:sho|lena|lilli|memoria\w*|tudastar\w*)\b/,/\b(?:tarol\w*|szinkron\w*|memoria\w*|tudastar\w*)\b/],
 ['design',/\b(?:sho|lena|felulet\w*|ui|design)\b/,/\b(?:szin\w*|design\w*|felulet\w*|elrendezes\w*)\b/],
 ['architecture',/\b(?:sho|lena|lilli|backend|supabase|bridge|ota|api)\b/,/\b(?:backend|supabase|bridge|ota|api|integracio\w*|adatbazis\w*)\b/]
];
const DECISION=/^(?:dontes\s*:|(?:a\s+)?(?:sho|lena|lilli|memoria|tudastar|backend|felulet)\b.{0,220}\b(?:legyen|maradjon|marad|hasznaljuk|ne hasznaljuk|ne valtozzon|kizarolag|nem kell|nem lesz)\b|(?:innentol|ezentul)\b)/i;
const AMBIGUOUS=/[?]|(?:^|\s)(?:talan|lehetne|szerinted|mi lenne|ha|peldaul|idezet|tesztadat|tesztpelda|nem tudom)(?:\s|$)/;
// Deliberately narrow preference vocabulary: canonical text only, not a personal transcript.
// Stored as a user-approved SHO assistant configuration decision through the existing RPC.
const PREFERENCE_RULES=[
 {id:'lilli-pref-length',re:/^(?:a )?(?:sho|lena(?: 2)?) valaszai (?:ezentul )?legyenek (rovid(?:ek)?|reszletes(?:ek)?)[.!]?$/,note:m=>m[1].startsWith('rovid')?'A Léna válaszai legyenek rövidek.':'A Léna válaszai legyenek részletesek.'},
 {id:'lilli-pref-language',re:/^(?:a )?(?:sho|lena(?: 2)?) (?:ezentul )?valaszoljon (magyarul|angolul)[.!]?$/,note:m=>m[1]==='magyarul'?'A Léna válaszoljon magyarul.':'A Léna válaszoljon angolul.'},
 {id:'lilli-pref-humor',re:/^(?:a )?(?:sho|lena(?: 2)?) valaszai (?:ezentul )?legyenek (humorosak|humormentesek)[.!]?$/,note:m=>m[1]==='humorosak'?'A Léna válaszai legyenek humorosak.':'A Léna válaszai legyenek humormentesek.'},
 {id:'lilli-pref-format',re:/^(?:a )?(?:sho|lena(?: 2)?) valaszai (?:ezentul )?legyenek (tagoltak|folyamatos szoveguek)[.!]?$/,note:m=>m[1]==='tagoltak'?'A Léna válaszai legyenek tagoltak.':'A Léna válaszai legyenek folyamatos szövegűek.'}
];
function preferenceCandidate(q,profile,authorized,existingRecords){
 for(const rule of PREFERENCE_RULES){
  const m=fold(q).match(rule.re);if(!m)continue;
  const note=rule.note(m),id=rule.id,command='Közös SHO projektmemória: '+id+' | '+note;
  const result=prepareMemoryCandidate({question:command,profile,authorized,existingRecords});
  if(result.status!=='review_required')return {status:result.status,candidates:[]};
  const previous=existingRecords.find(r=>r?.profile===profile&&r?.key==='pm-sync-'+id);
  return {status:'review_required',candidates:[{id,topic:'assistant_preference',note,command,approvalRequired:true,source:'current_user_turn',profile,operation:result.candidate.operation,...(previous?{previousNote:previous.summary}:{})}]};
 }
 return null;
}
export async function proposeTurnMemory({question='',profile='',enabled=false,authorized=false,existingRecords=[],completed=false,privateMode=false,medical=false}={}){
 if(!enabled||!authorized||!completed||!privateMode||medical||!profile||typeof question!=='string')return {status:'not_eligible',candidates:[]};
 if(question.length>1000||/[\r\n]/.test(question))return {status:'no_candidate',candidates:[]};
 const q=question.trim(),n=fold(q);
 if(!q||SENSITIVE.test(n)||AMBIGUOUS.test(n))return {status:'no_candidate',candidates:[]};
 const preference=preferenceCandidate(q,profile,authorized,existingRecords);if(preference)return preference;
 if(!DECISION.test(n))return {status:'no_candidate',candidates:[]};
 const topic=RULES.find(([,subject,detail])=>subject.test(n)&&detail.test(n))?.[0];
 if(!topic||q.length<20||q.length>400)return {status:'no_candidate',candidates:[]};
 // Exact duplicate suppression across existing project notes; no inferred overwrite.
 const same=existingRecords.some(r=>r?.profile===profile&&r.category==='project'&&fold(r.summary).trim()===n);
 if(same)return {status:'unchanged',candidates:[]};
 // Exact normalized user text fingerprint; 128 bits of SHA-256 for stable idempotency.
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(q.normalize('NFC')));
 const hash=Array.from(new Uint8Array(bytes).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
 const id='lilli-'+(topic==='architecture'?'arch':topic)+'-'+hash;
 const command='Közös SHO projektmemória: '+id+' | '+q;
 const candidate=prepareMemoryCandidate({question:command,profile,authorized,existingRecords});
 if(candidate.status!=='review_required'||candidate.candidate.operation!=='create')return {status:candidate.status==='review_required'?'conflict':candidate.status,candidates:[]};
 return {status:'review_required',candidates:[{id,topic,note:q,command,approvalRequired:true,source:'current_user_turn',profile}]};
}
// Classic may carry only one explicitly approved project decision, not a chat archive.
export async function makeClassicHandoff({candidate,profile,authorized=false,approved=false}={}){
 if(!authorized||!approved||!candidate||candidate.profile!==profile||candidate.approvalRequired!==true||candidate.source!=='current_user_turn')return null;
 const rebuilt=await proposeTurnMemory({question:candidate.note,profile,enabled:true,authorized:true,completed:true,privateMode:true});
 const c=rebuilt.candidates[0];
 if(!c||c.id!==candidate.id||c.command!==candidate.command)return null;
 return {schema:'sho.classic-memory-handoff/1',profile,id:c.id,command:c.command,
  instructions:'Verify the authenticated profile and existing shared project-memory permissions. Save only using the existing authorized write path after explicit approval. If unavailable, do not claim a save. Do not copy chat history or health data.'};
}
