// Source contract only. Actual launch requires a physical Android device.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Native Voice pilot is opt-in and does not change ordinary search',()=>{
 const html=read('sh9/ask-lena/index.html');
 assert.match(html,/id="lenaNativeVoice" href="healthhubconnect:\/\/lena-voice-pilot"[^>]+ hidden>/);
 assert.match(html,/id="mic" form="lenaAskForm"/);
 assert.ok(html.includes("new URLSearchParams(location.search).get('voicepilot')==='1'"));
 assert.ok(html.includes("const nativeVoicePilot=!keyAdminMode"));
 assert.match(html,/#lenaNativeVoice\[hidden\]\{display:none!important\}/);
 for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim())new vm.Script(m[1]);
});
test('Native launch is constrained to approved source, gesture and exported component',()=>{
 const base='healthhub/android-bridge/app/src/main/';
 const kt=read(base+'java/hu/zsoltmonika/healthhubbridge/Sh9WebActivity.kt');
 const manifest=read(base+'AndroidManifest.xml');
 const route=kt.slice(kt.indexOf('if (u.scheme == "healthhubconnect" && u.host == "lena-voice-pilot")'),kt.indexOf('u.host == "auth-start"'));
 assert.ok(route.includes('request.isForMainFrame && request.hasGesture() && isPilotPage'));
 assert.ok(route.includes('source.getQueryParameter("voicepilot") == "1"'));
 assert.ok(route.includes('trustedPage(source)'));
 assert.ok(route.includes('u.encodedQuery == null && u.encodedFragment == null'));
 const launch=kt.slice(kt.indexOf('private fun launchLenaNativeVoicePilot()'),kt.indexOf('private fun hideBars()'));
 assert.ok(launch.includes('com.openai.voice.assistant.AssistantActivity'));
 assert.ok(launch.includes('info.exported && info.enabled'));
 assert.ok(launch.includes('ContextCompat.checkSelfPermission'));
 assert.ok(launch.includes('catch (_: SecurityException)'));
 assert.doesNotMatch(launch,/api\.openai\.com|RECORD_AUDIO|addJavascriptInterface|putExtra\(/);
 assert.ok(manifest.includes('<package android:name="com.openai.chatgpt" />'));
});
