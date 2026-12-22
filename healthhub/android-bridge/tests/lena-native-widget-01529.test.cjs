'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const surface=read(dir+'LenaWidgetSurface.java');
const settings=read(dir+'LenaWidgetSettingsActivity.java');
const web=read(dir+'Sh9WebActivity.kt');
const manifest=read('app/src/main/AndroidManifest.xml');
test('real ChatGPT RemoteViews, explicit Android binding and local off switch',()=>{
 for(const s of [surface,settings]){
  assert.match(s,/com\.openai\.chatgpt/);
  assert.match(s,/host\.createView\(/);
  assert.match(s,/lena_native_widget_v1/);
  assert.doesNotMatch(s,/performClick\(|getDeclaredMethod\(|PendingIntent\.|AssistantActivity|RECORD_AUDIO/);
 }
 assert.match(settings,/ACTION_APPWIDGET_BIND/);
 assert.match(settings,/result!=RESULT_OK/);
 assert.match(settings,/putBoolean\("enabled",false\)/);
 assert.match(settings,/Léna Live kikapcsolása/);
 assert.match(surface,/getBoolean\("enabled", false\)/);
 assert.match(surface,/if \(!page \|\| !foreground/);
 assert.match(surface,/hostWidthDp = Math.max\(compactWidthDp, info\.minWidth\)/);
  assert.match(surface,/slot\.setClipChildren\(true\)/);
  assert.match(surface,/Gravity\.CENTER/);
  assert.match(surface,/widget\.setTranslationX\(cropOffsetXDp \* density\)/);
});
test('settings only from trusted first-party voice settings, real main-frame gesture',()=>{
 assert.match(web,/request\.isForMainFrame && request\.hasGesture\(\) && lenaVoiceSettingsPage\(source\)/);
 assert.match(web,/trustedPage\(u\) && u\.path in setOf\("\/berlet-app\/sh9\/ask-lena\/voice-bridge\/"/);
 assert.match(web,/u\.getQueryParameter\("admin"\) != "1"/);
 assert.match(web,/lenaWidget\?\.setPage\(false\)/);
 assert.match(web,/lenaWidget\?\.pause\(\)/);
 assert.match(manifest,/<activity android:name="\.LenaWidgetSettingsActivity" android:exported="false"/);
 assert.match(manifest,/<package android:name="com\.openai\.chatgpt"/);
});
