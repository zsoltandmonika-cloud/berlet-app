// M3 deterministic workflow reducer. Server must authenticate commands, verify scope and grant evidence,
// persist atomically with compare-and-swap, and dispatch through a separately authorized adapter.
// This module itself cannot execute any external work.
const terminal=new Set(['completed','stopped','failed']);
const states=new Set(['queued','running','testing','paused','blocked','completed','stopped','failed']);
const eventTypes=new Set(['start','pause','resume','begin_test','test_pass','test_fail','block','recover','stop']);
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const copy=s=>({...s,milestoneIds:[...s.milestoneIds],events:s.events.map(e=>({...e}))});
export function createWorkflow({id,milestoneIds,maxRetries=2,createdAt}={}){
 if(!validId(id)||!Array.isArray(milestoneIds)||milestoneIds.length<1||milestoneIds.length>24||!milestoneIds.every(validId)||new Set(milestoneIds).size!==milestoneIds.length||!Number.isInteger(maxRetries)||maxRetries<0||maxRetries>3||!Number.isSafeInteger(createdAt)||createdAt<0)throw Error('INVALID_WORKFLOW');
 return {id,status:'queued',milestoneIds:[...milestoneIds],index:0,retries:0,maxRetries,createdAt,updatedAt:createdAt,version:0,resumeState:null,events:[]};
}
export function transition(state,event){
 if(!state||!states.has(state.status)||!Array.isArray(state.events)||!event||!validId(event.id)||!eventTypes.has(event.type)||!Number.isSafeInteger(event.at))throw Error('INVALID_EVENT');
 const prior=state.events.find(e=>e.id===event.id);
 if(prior){if(prior.type!==event.type||prior.at!==event.at||prior.expectedVersion!==event.expectedVersion)throw Error('EVENT_ID_CONFLICT');return copy(state)}
 if(event.expectedVersion!==state.version)throw Error('VERSION_CONFLICT');
 if(event.at<state.updatedAt)throw Error('TIME_REGRESSION');
 if(terminal.has(state.status))throw Error('TERMINAL');
 if(state.events.length>=5000)throw Error('EVENT_LIMIT');
 const next=copy(state);
 const from=state.status;
 const requireState=(...allowed)=>{if(!allowed.includes(from))throw Error('INVALID_TRANSITION')};
 switch(event.type){
  case 'start':requireState('queued');next.status='running';break;
  case 'pause':requireState('running','testing');next.resumeState=from;next.status='paused';break;
  case 'resume':requireState('paused');if(!['running','testing'].includes(state.resumeState))throw Error('INVALID_RESUME');next.status=state.resumeState;next.resumeState=null;break;
  case 'begin_test':requireState('running');next.status='testing';break;
  case 'test_pass':requireState('testing');next.index++;next.retries=0;next.status=next.index===state.milestoneIds.length?'completed':'running';break;
  case 'test_fail':requireState('testing');if(state.retries>=state.maxRetries){next.status='failed'}else{next.retries++;next.status='running'}break;
  case 'block':requireState('running','testing');next.resumeState=from;next.status='blocked';break;
  case 'recover':requireState('blocked');if(!['running','testing'].includes(state.resumeState))throw Error('INVALID_RESUME');next.status=state.resumeState;next.resumeState=null;break;
  case 'stop':next.status='stopped';next.resumeState=null;break;
 }
 next.version++;next.updatedAt=event.at;
 next.events.push({id:event.id,type:event.type,at:event.at,expectedVersion:event.expectedVersion,from,to:next.status,milestoneIndex:state.index});
 return next;
}
export function replay(config,events){
 return events.reduce((s,e)=>transition(s,e),createWorkflow(config));
}
