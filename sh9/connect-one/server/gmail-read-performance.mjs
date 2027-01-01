// Request-scoped diagnostics. Never log tokens, URLs, mail data or account/profile identifiers.
export const GMAIL_PROGRESSIVE_PAGE_SIZE=10;
export function recentPageSize(provider,defaultSize=50){
 return provider==='gmail'?GMAIL_PROGRESSIVE_PAGE_SIZE:defaultSize;
}
export function createGmailReadTiming({enabled,authorize,fetcher,clock=()=>performance.now(),log=console.info}){
 if(!enabled)return {authorize,fetcher,finish(){}};
 const started=clock();let grants=0,grantMs=0,requests=0,httpMs=0,finished=false;
 return {
  async authorize(...args){const start=clock();grants++;try{return await authorize(...args)}finally{grantMs+=clock()-start}},
  async fetcher(...args){const start=clock();requests++;try{return await fetcher(...args)}finally{httpMs+=clock()-start}},
  finish(outcome){if(finished)return;finished=true;log('CONNECT_ONE_GMAIL_PERF '+JSON.stringify({outcome:outcome==='ok'?'ok':'failed',totalMs:Math.round(clock()-started),grants,grantMs:Math.round(grantMs),requests,httpMs:Math.round(httpMs)}))}
 };
}
