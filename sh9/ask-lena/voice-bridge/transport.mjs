// Voice Bridge pilot: pure configuration / signaling helpers, no provider call on import.
export const MODEL='gpt-realtime-2.1-mini';
export const VOICES=Object.freeze(['marin','cedar','coral','sage']);
export const EFFORTS=Object.freeze(['minimal','low','medium','high','xhigh']);
export const PILOT_SECONDS=60;
export function config(voice,effort,core){
 if(!VOICES.includes(voice)||!EFFORTS.includes(effort))throw Error('invalid_voice_config');
 if(typeof core!=='string'||core.length<100||core.length>8000)throw Error('invalid_personality');
 return {type:'realtime',model:MODEL,output_modalities:['audio'],audio:{output:{voice}},reasoning:{effort},max_output_tokens:1024,tools:[],tool_choice:'none',instructions:core+' Hangos beszélgetés: természetes magyar mondatok, beszédhelyzethez igazodó ritmus és tömör, megszakítható válasz. Ne állítsd, hogy elérsz élő SHO-adatot vagy másik beszélgetést; ebben a hangpilotban nincs ilyen eszköz. Kérd a felhasználót, hogy a személyes és élő adatokat a megfelelő SHO felületen kérje le.'};
}
export function acceptsOffer(sdp){
 return typeof sdp==='string'&&sdp.length>=20&&sdp.length<=32768&&/^v=0\r?\n/.test(sdp)&&/^m=audio\s/m.test(sdp)&&!/^m=video\s/m.test(sdp);
}
export function callId(location){
 if(typeof location!=='string'||location.length>256)return null;
 try{const u=new URL(location,'https://api.openai.com');if(u.origin!=='https://api.openai.com'||u.search||u.hash)return null;
 return u.pathname.match(/^\/v1\/realtime\/calls\/([A-Za-z0-9_-]{1,128})$/)?.[1]||null;
 }catch{return null}
}
export async function connectProvider({fetcher,credential,sdp,session,safetyId,signal}){
 if(!acceptsOffer(sdp))throw Error('invalid_offer');
 const fd=new FormData();fd.set('sdp',sdp);fd.set('session',JSON.stringify(session));
 const r=await fetcher('https://api.openai.com/v1/realtime/calls',{method:'POST',headers:{Authorization:'Bearer '+credential,'OpenAI-Safety-Identifier':safetyId},body:fd,redirect:'error',signal});
 if(!r.ok)throw Error('provider_connect_'+r.status);
 const id=callId(r.headers.get('Location')),answer=await r.text();
 if(!id||!acceptsOffer(answer))throw Error('provider_invalid_answer');
 return {id,sdp:answer};
}
export async function disconnectProvider({fetcher,credential,id,signal}){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error('invalid_call');
 const r=await fetcher('https://api.openai.com/v1/realtime/calls/'+encodeURIComponent(id)+'/hangup',{method:'POST',headers:{Authorization:'Bearer '+credential},redirect:'error',signal});
 return r.ok||r.status===404;
}
