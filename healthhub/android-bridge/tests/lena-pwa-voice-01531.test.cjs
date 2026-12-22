'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const main=read(dir+'MainActivity.kt');
const quick=read(dir+'LenaWidgetQuickActivity.java');
const manifest=read('app/src/main/AndroidManifest.xml');
const pwa=read('../../sh9/ask-lena/pwa-voice-pilot-v1.js');
test('existing settings route: exact URI, real VIEW intent, local owner, no automatic voice',()=>{
 assert.ok(main.includes('i == null || i.action != Intent.ACTION_VIEW'));
 assert.ok(main.includes('i.data?.toString() != "healthhubconnect://settings?voice=widget"'));
 assert.ok(main.includes('deviceOwnerProfile() !in setOf("zsolt", "monika")'));
 assert.ok(main.includes('startActivity(Intent(this, LenaWidgetQuickActivity::class.java))'));
 assert.ok(main.indexOf('if (openLenaWidgetPilot(intent)) { finish(); return }')<main.indexOf('setContentView(buildUi())'));
 assert.ok(main.includes('super.onNewIntent(intent)\n        if (openLenaWidgetPilot(intent)) return'));
 assert.match(manifest,/<activity android:name="\.LenaWidgetQuickActivity" android:exported="false"/);
 assert.match(quick,/surface=new LenaWidgetSurface\(this,slot\)/);
 assert.match(quick,/surface\.resume\(\)/);
 assert.match(quick,/surface\.pause\(\)/);
 assert.doesNotMatch(quick,/performClick\(|PendingIntent\.|RECORD_AUDIO|https?:\/\//);
});
function launch({search='?lenaVoicePilot=1',hash='#z',owner='z',ua='Android Chrome',exists=false}={}){
 const inserts=[],styles=[];
 const field={querySelector:id=>id==='#draft'?{}:null,classList:{add(c){field.cls=c}},insertBefore(a,ref){assert.equal(ref,mic);inserts.push(a)}};
 const mic={closest:sel=>sel==='.voiceField'?field:null};
 const d={readyState:'complete',getElementById(id){return id==='mic'?mic:id==='hhLenaLivePilot'&&exists?{}:null},createElement(tag){return {tag,setAttribute(k,v){this[k]=v}}},head:{appendChild(s){styles.push(s)}}};
 const w={location:{search,hash},navigator:{userAgent:ua},localStorage:{getItem:()=>owner}};
 vm.runInNewContext(pwa,{window:w,document:d,URLSearchParams});
 return {inserts,styles,field};
}
test('PWA opt-in launcher does not affect dictation/send or default users',()=>{
 for(const opts of [{search:''},{search:'?lenaVoicePilot=1&admin=1'},{hash:'#x',owner:'x'},{ua:'Desktop Chrome'},{exists:true}])assert.equal(launch(opts).inserts.length,0);
 assert.equal(launch({hash:'#m'}).inserts.length,1);
 assert.equal(launch({hash:'',owner:'m'}).inserts.length,1);
 const a=launch();assert.equal(a.inserts.length,1);assert.equal(a.styles.length,1);
 assert.equal(a.inserts[0].tag,'a');assert.equal(a.inserts[0].href,'intent://settings?voice=widget#Intent;scheme=healthhubconnect;package=hu.zsoltmonika.healthhubbridge;end');
 assert.match(a.styles[0].textContent,/right:88px;top:50%;transform:translateY\(-50%\);width:42px;height:42px/);
 assert.equal(a.field.cls,'hh-lena-live-pilot');
});
