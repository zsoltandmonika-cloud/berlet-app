// Plan B v12 candidate, not deployment. Apply only to verified sho-lena2 v11 export.
// Existing pics.ts, authentication, pricing accounting, model selection and UI remain unchanged.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const patch=[
  [
    "function routeQuestion(question){",
    "function routeQuestion(question,hasHistory=false){"
  ],
  [
    "|utazas|latnivalo|hirek",
    "|utazas|latnivalo|panoramavasut|vasut|vonat|viadukt|hirek"
  ],
  [
    "const engage=!privateData&&substantiveQuestion(q);\n return {research,complex:complex||research||engage,privateData,product:productResearch};",
    "const travelResearch=!privateData&&/panoramavasut|vasut|vonat|viadukt/.test(q)&&/legszebb|legjobb|ajanl|melyik|melyek|hasonlit|top|utvonal/.test(q);\n const liveResearch=research||travelResearch;\n const simple=!hasHistory&&!privateData&&!liveResearch&&!complex&&!publicTopic&&!fresh&&!product&&(/^(?:mi az|mit jelent|mi a jelentese|mi a definicioja)\\s+[^?]{1,70}\\??$/.test(q)||/^(?:mennyi\\s+)?\\d{1,5}\\s*[+*\\-]\\s*\\d{1,5}\\s*\\??$/.test(q));\n const engage=!privateData&&substantiveQuestion(q)&&!simple;\n const deepResearch=liveResearch&&(travelResearch||complex||/legjobb|legszebb|hasonlit|osszevet|forrasokkal|teszt|review|melyik|kutass/.test(q));\n return {research:liveResearch,complex:complex||liveResearch||engage,privateData,product:productResearch,deepResearch};"
  ],
  [
    "const route=routeQuestion(question);",
    "const route=routeQuestion(question,history.length>0);"
  ],
  [
    "search_context_size:'low'}],tool_choice:'required',max_tool_calls:1",
    "search_context_size:route.deepResearch?'medium':'low'}],tool_choice:'required',max_tool_calls:route.deepResearch?3:1"
  ],
  [
    "Egy célzott kereséssel keress gyártói műszaki adatlapot",
    "Célzott keresésekkel keress gyártói műszaki adatlapot"
  ]
];
const cases=[
  [
    "Melyik Európa öt legszebb panorámavasútja?",
    false,
    true,
    true,
    false,
    true
  ],
  [
    "Mi az a fotoszintézis?",
    false,
    false,
    false,
    false,
    false
  ],
  [
    "Mit jelent a CPU?",
    false,
    false,
    false,
    false,
    false
  ],
  [
    "2 + 3",
    false,
    false,
    false,
    false,
    false
  ],
  [
    "Szia",
    false,
    false,
    false,
    false,
    false
  ],
  [
    "Milyen ma az időjárás?",
    false,
    true,
    true,
    false,
    false
  ],
  [
    "Hasonlítsd össze a Samsung Galaxy Buds4 Pro és Sony fejhallgatót",
    false,
    true,
    true,
    false,
    true
  ],
  [
    "Saját adataimat keresd meg az interneten",
    false,
    false,
    false,
    true,
    false
  ],
  [
    "Mi az a fotoszintézis?",
    true,
    false,
    true,
    false,
    false
  ],
  [
    "Elemezd a döntés kockázatait",
    false,
    false,
    true,
    false,
    false
  ],
  [
    "aktuális GDP adatok",
    false,
    true,
    true,
    false,
    false
  ],
  [
    "Melyik vonat a legszebb? saját cím",
    false,
    false,
    false,
    true,
    false
  ]
];
function apply(s){for(const [a,b] of patch){assert.equal(s.split(a).length,2,'Unexpected source; abort');s=s.replace(a,b)}return s}
function verify(s){const get=new Function(s.slice(s.indexOf('const fold='),s.indexOf('function sourceURL'))+'\nreturn routeQuestion;')();for(const [q,h,r,c,p,d] of cases){const a=get(q,h);assert.deepEqual([a.research,a.complex,a.privateData,a.deepResearch],[r,c,p,d],q)}return cases.length;}
module.exports={apply,verify};
if(require.main===module){assert.equal(process.argv.length,4,'Usage: node patch.cjs v11-index.ts candidate-index.ts');const src=fs.readFileSync(process.argv[2],'utf8'),candidate=apply(src);console.log(verify(candidate)+' routing tests PASS; no network calls');fs.writeFileSync(process.argv[3],candidate,{flag:'wx'});}
