// Candidate-only patch on exact v11 export, after patch.cjs. No deployment.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const edits=[
  [
    "const response=await run(text=>send({type:'preview',text}),abort.signal);",
    "const response=await run(text=>send({type:'preview',text}),abort.signal,progress=>send({type:'progress',...progress}));"
  ],
  [
    "   return (async()=>{\n    try{\n     const response=await run",
    "   void (async()=>{\n    try{\n     const response=await run"
  ],
  [
    " const trace=crypto.randomUUID().slice(0,8),started=Date.now();",
    " async function run(emit=null,signal=null,report=null){\n const trace=crypto.randomUUID().slice(0,8),started=Date.now();\n report?.({phase:'start',dual:route.complex});"
  ],
  [
    "async function api(payload,timeout,preview=null,cancel=null){",
    "async function api(payload,timeout,preview=null,cancel=signal){\n  if(cancel?.aborted)throw new DOMException('Aborted','AbortError');"
  ],
  [
    " stage('lilli_engagement',route.complex?(memoNotes?'cache':lilliStatus):'not_applicable');",
    " stage('lilli_engagement',route.complex?(memoNotes?'cache':lilliStatus):'not_applicable');\n if(route.complex)report?.({phase:'lilli_done',status:memoNotes?'cache':lilliStatus});"
  ],
  [
    "async function finish(emit=null,signal=null){",
    "async function finish(emit=null,signal=null){\n  report?.({phase:'lena_start'});"
  ],
  [
    " // Only the known public product pilot opts into streaming; old clients keep the JSON contract.\n if(data.stream===true&&offerSubject&&!route.privateData)return streamedReply(finish,req.signal);\n return await finish();",
    " return await finish(emit,signal);\n }\n // Public requests can stream real phase events; private and legacy requests keep JSON.\n if(data.stream===true&&!route.privateData)return streamedReply(run,req.signal);\n return await run(null,req.signal);"
  ]
];
function apply(s){for(const [a,b] of edits){assert.equal(s.split(a).length,2,'Unexpected backend source');s=s.replace(a,b)}return s}
module.exports={apply};
if(require.main===module){assert.equal(process.argv.length,4,'Usage: node progress-patch.cjs v12-index.ts progress-index.ts');fs.writeFileSync(process.argv[3],apply(fs.readFileSync(process.argv[2],'utf8')),{flag:'wx'});}
