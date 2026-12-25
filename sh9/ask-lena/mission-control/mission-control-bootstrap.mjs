// One controller per existing Mission Control DOM. Project intake is independent of Oracle.
import {readRuntime,mountRuntimeSetup} from './personal-runtime-link.mjs?v=20261221-5';
import {mountProjectInbox} from './project-inbox.mjs?v=20261221-5';
import {mountTwinMonitor} from './kistesho-monitor.mjs?v=1';
// Keep interaction disabled during asynchronous controller loading.
const language=document.getElementById('language'),create=document.getElementById('open-create');
if(language)language.disabled=true;
if(create)create.disabled=true;
const configReady=new Promise(resolve=>{
 if(window.HH_CENTRAL_VAULT){resolve();return}
 const s=document.createElement('script');
 s.src='../../../healthhub/central-vault/config.js?v=20261221-5';
 const timer=setTimeout(resolve,8000);
 const done=()=>{clearTimeout(timer);resolve()};
 s.onload=s.onerror=done;document.head.append(s)
});
mountProjectInbox({configReady});
mountTwinMonitor({configReady});
const runtime=readRuntime(localStorage);
if(runtime){
 document.documentElement.dataset.mcMode='personal';
 await import('./pwa-runtime-ui.mjs?v=20261224-project-execution-5');
 mountRuntimeSetup({connectedMode:true});
}else{
 document.documentElement.dataset.mcMode='planning';
 await import('./mission-setup.mjs');
 await import('./project-ui.mjs');
 await import('./dashboard-client.mjs');
 await import('./worker-status.mjs?v=20261220-7');
 await configReady;
 await import('./realtime-bootstrap.mjs?v=20261220-7');
 await import('./native-chat-link.mjs?v=20261220-1');
 await import('./worker-cadence.mjs?v=20261220-2');
 mountRuntimeSetup();
 if(create)create.disabled=false;
}
if(language)language.disabled=false;
document.documentElement.dataset.mcReady='1';

