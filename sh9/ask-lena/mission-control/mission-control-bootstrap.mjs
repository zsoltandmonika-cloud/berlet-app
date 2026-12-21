// Exactly one active controller for the existing Mission Control DOM.
import {readRuntime,mountRuntimeSetup} from './personal-runtime-link.mjs?v=20261221-4';
const runtime=readRuntime(localStorage);
if(runtime){
 document.documentElement.dataset.mcMode='personal';
 // The legacy planning, public telemetry and cloud realtime controllers are
 // deliberately not started. No health/Vault session is used by this mode.
 await import('./pwa-runtime-ui.mjs?v=20261221-4');
 mountRuntimeSetup({connectedMode:true});
 // The existing central owner session is used ONLY for the read-only project inbox.
 // It is never forwarded to the private Oracle runtime or a search provider.
 await new Promise(resolve=>{const s=document.createElement('script');s.src='../../../healthhub/central-vault/config.js';s.onload=s.onerror=resolve;document.head.append(s)});
 const {mountProjectInbox}=await import('./project-inbox.mjs?v=20261221-4');
 mountProjectInbox();
}else{
 document.documentElement.dataset.mcMode='planning';
 await import('./mission-setup.mjs');
 await import('./project-ui.mjs');
 await import('./dashboard-client.mjs');
 await import('./worker-status.mjs?v=20261220-7');
 // Preserve existing planning-mode behavior only.
 await new Promise(resolve=>{const s=document.createElement('script');s.src='../../../healthhub/central-vault/config.js';s.onload=s.onerror=resolve;document.head.append(s)});
 await import('./realtime-bootstrap.mjs?v=20261220-7');
 await import('./native-chat-link.mjs?v=20261220-1');
 await import('./worker-cadence.mjs?v=20261220-2');
 mountRuntimeSetup();
 const {mountProjectInbox}=await import('./project-inbox.mjs?v=20261221-4');
 mountProjectInbox();
}
