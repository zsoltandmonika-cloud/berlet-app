// LAB only; apply after patch, progress, google bridge patches. No LIVE deployment.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const edits=[
  [
    "async function handler(req:Request){",
    "/* LAB only. One globally claimable public pilot. No setup, forget, arbitrary question or history. */\nconst LAB_QUESTION='Melyik Európa öt legszebb panorámavasútja?';\nconst LAB_STYLE='Magyarul. Adj egy rövid összegzést, majd öt külön számozott ## címsort a vasút nevével. Mindegyiknél helyszín, jellegzetes táj, gyakorlati szempont és a ténylegesen ellenőrzött [F] forrásazonosító. Ha a források nem igazolják az adatot, jelöld. Ne adj fiktív árat, menetrendet, forrást. Szubjektív válogatás, ne állíts hivatalos rangsort.';\nconst LAB_MAX_RECORDED_SPEND=4800000000;\nasync function labTrialAvailable(base,service){\n try{\n  const response=await fetch(base+'/rest/v1/sho_lena_lab_runs_v1?pilot_key=eq.rail-v1&select=pilot_key',{headers:{apikey:service,Authorization:'Bearer '+service},signal:AbortSignal.timeout(3500),redirect:'error'});\n  if(!response.ok)return false;\n  const rows=await response.json();return Array.isArray(rows)&&rows.length===0;\n }catch{return false}\n}\nasync function claimLabTrial(base,service){\n try{\n  const response=await fetch(base+'/rest/v1/sho_lena_lab_runs_v1',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({pilot_key:'rail-v1'}),signal:AbortSignal.timeout(3500),redirect:'error'});\n  return response.status===201;\n }catch{return false}\n}\n\nasync function handler(req:Request){"
  ],
  [
    "!['status','setup','forget','ask','init'].includes(data.action)",
    "!['status','ask','init'].includes(data.action)"
  ],
  [
    " const profile=data.profile==='m'?'monika':'zsolt';",
    " const profile=data.profile==='m'?'monika':'zsolt';\n if(data.action==='ask'&&String(data.question||'').split('\\n\\n[Asszisztensi válaszadási irányelvek]\\n')[0].trim()!==LAB_QUESTION)return json({error:'A LAB kizárólag a referencia-kérdést fogadja.'},400);"
  ],
  [
    " const state=(error='')=>json({ready:row.ready,spent,error});\n if(data.action==='init')return json({ready:row.ready,spent,pics});\n if(data.action!=='ask')return state();",
    " let labAvailable=Number.isSafeInteger(spent)&&spent>=0&&spent<LAB_MAX_RECORDED_SPEND&&await labTrialAvailable(base,service);\n const state=(error='')=>json({ready:row.ready,spent,error,labAvailable});\n if(data.action==='init')return json({ready:row.ready,spent,pics,labAvailable});\n if(data.action!=='ask')return state();"
  ],
  [
    " const secret=row.credential;",
    " if(!labAvailable)return state('A LAB próba nem elérhető: a próba már lefoglalt, a költségvédelem aktív vagy a keret nem ellenőrizhető.');\n const secret=row.credential;"
  ],
  [
    " const style=parts.slice(1).join('\\n').slice(0,6000);",
    " const style=LAB_STYLE;"
  ],
  [
    " const history=(Array.isArray(data.history)?data.history:[]).filter(x=>Array.isArray(x)&&x.length===2&&x.every(y=>typeof y==='string')).slice(-6).map(x=>[x[0].slice(0,2500),x[1].slice(0,5000)]);",
    " const history=[];"
  ],
  [
    " const route=routeQuestion(question,history.length>0);",
    " if(req.signal?.aborted)return state('Megszakított LAB próba.');\n if(!await claimLabTrial(base,service)){labAvailable=false;return state('A LAB próba már elindult, vagy nem lehet biztonságosan lefoglalni.');}\n labAvailable=false;\n const route=routeQuestion(question,false);"
  ],
  [
    "Deno.env.get('SHO_GOOGLE_RESEARCH_ENABLED')==='true'",
    "true"
  ],
  [
    "answer,validation:'partial',engine:'3.0'",
    "answer,labAvailable:false,validation:'partial',engine:'3.0'"
  ],
  [
    "answer,validation:lilliStatus,engine:'3.0'",
    "answer,labAvailable:false,validation:lilliStatus,engine:'3.0'"
  ]
];
function apply(s){for(const [a,b] of edits){assert.equal(s.split(a).length,2,'Unexpected backend source');s=s.replace(a,b)}return s}
module.exports={apply};
if(require.main===module){assert.equal(process.argv.length,4);fs.writeFileSync(process.argv[3],apply(fs.readFileSync(process.argv[2],'utf8')),{flag:'wx'})}
