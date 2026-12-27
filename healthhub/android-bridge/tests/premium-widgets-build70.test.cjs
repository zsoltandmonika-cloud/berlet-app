'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const p=read(dir+'ConnectOneWidgetProvider.kt');
const n=read(dir+'ConnectOneNativeRefresh.kt');
const r=read(dir+'ConnectOneLiveWidgetRenderer.kt');
const o=read(dir+'PremiumWidgetOptions.kt');
const l=read(dir+'WidgetLocale.kt');
const w=read(dir+'Sh9WebActivity.kt');
const xml=read('app/src/main/res/layout/connect_one_widget.xml');
const chip=read('app/src/main/res/layout/co_premium_chip.xml');
const list=read('app/src/main/res/drawable/co_premium_list.xml');
const gradle=read('app/build.gradle.kts');
test('Save commits, verifies read-back, rolls back on failure and never re-pairs',()=>{
 const save=p.slice(p.indexOf('fun saveForm()'),p.indexOf('autoPair.setOnClickListener'));
 assert.match(save,/putString\("widget:\$id",cfg\.encode\(\)\)\.commit\(\)/);
 assert.match(save,/ConnectOnePilotConfig\.decode\(store\.getString\("widget:\$id",null\)\)==cfg/);
 assert.match(save,/saveOptions\(\)/);
 assert.match(save,/store\.edit\(\)\.putString\("widget:\$id",oldConfig\)\.commit\(\)/);
 assert.match(save,/scheduleAfterSettings\(this\)/);
 assert.match(save,/Beállítások mentve és frissítés elindítva/);
 assert.doesNotMatch(save,/preparePairing|startActivity|finishPairing/);
 assert.match(p,/PremiumWidgetOptions\.saveVerified/);
 assert.match(o,/fun saveVerified/);
});
test('settings refresh replaces stale queued work without touching the pairing lease',()=>{
 const fn=n.slice(n.indexOf('fun scheduleAfterSettings'),n.indexOf('fun stopIfEmpty'));
 assert.match(fn,/ExistingWorkPolicy\.REPLACE/);
 assert.doesNotMatch(fn,/clear\(|preparePairing|finishPairing/);
});
test('four account chips fit in one compact horizontal row',()=>{
 assert.match(r,/entries\.chunked\(4\)/);
 assert.match(xml,/<LinearLayout android:id="@\+id\/co_widget_accounts" android:orientation="vertical"/);
 assert.match(chip,/android:layout_height="32dp"/);
 assert.match(chip,/android:layout_margin="1dp"/);
 assert.match(read('app/src/main/res/layout/co_premium_chip_row.xml'),/android:orientation="horizontal"/);
});
test('widget chrome is compact and leaves more area to mail and calendar content',()=>{
 assert.match(xml,/android:padding="8dp"/);
 assert.match(xml,/android:layout_height="32dp"/);
 assert.match(xml,/co_widget_profile_line[\s\S]*android:layout_height="40dp"/);
 assert.match(xml,/co_widget_switch[\s\S]*android:layout_height="30dp"/);
 assert.match(list,/#99202A36/);
});
test('private titles remain consent-gated but their hidden state is explicit',()=>{
 assert.match(r,/Eseménynév rejtve/);
 assert.match(r,/Levél tárgya rejtve/);
 assert.match(p,/Levéltárgyak és naptáresemények nevei/);
 assert.match(p,/Event titles and mail subjects appear only when the first option is enabled/);
});
test('Hungarian is the default and explicit SH9 language wins',()=>{
 assert.match(l,/else->Locale\.forLanguageTag\("hu-HU"\)/);
 assert.match(w,/SH9_I18N_V1\?\.getLanguage\?\.\(\)\|\|localStorage\.getItem\('sh9-language-v1'\)\|\|'hu'/);
});
test('legacy untouched widgets migrate once to the darker premium glass, explicit choices survive',()=>{
 assert.match(p,/val opacity: Int = 92/);
 assert.match(p,/widgetVisualDefaultsV2:\$id/);
 assert.match(p,/config\.opacity==75[\s\S]*config\.accountColors==defaultColors/);
 assert.match(p,/config\.copy\(opacity=92\)/);
});
test('candidate is Build 70 / 0.15.42',()=>{
 assert.match(gradle,/versionCode = 70/);
 assert.match(gradle,/versionName = "0\.15\.42"/);
});

test('widget heading opens the authenticated system browser; row taps use the safe native trampoline',()=>{
 const manifest=read('app/src/main/AndroidManifest.xml');
 assert.match(p,/val home=Intent\(Intent\.ACTION_VIEW,Uri\.parse/);
 assert.match(p,/CATEGORY_BROWSABLE/);
 assert.match(p,/val rowIntent=Intent\(c,Sh9WebActivity::class\.java\)/);
 assert.match(p,/ACTION_CO_WIDGET_ITEM/);
 assert.match(p,/FLAG_ACTIVITY_SINGLE_TOP/);
 assert.match(manifest,/android:name="\.Sh9WebActivity" android:exported="false" android:launchMode="singleTop"/);
});
test('native item handoff sends only scoped metadata in a URL fragment, never credentials',()=>{
 const capture=w.slice(w.indexOf('private fun captureWidgetItem'),w.indexOf('private fun syncWidgetLocale'));
 const open=w.slice(w.indexOf('private fun openWidgetInBrowser'),w.indexOf('private fun syncWidgetLocale'));
 assert.match(capture,/JSONObject\(\)\.put\("profile",profile\)\.put\("provider",provider\)\.put\("connectionId",connection\)\.put\("itemId",item\)\.put\("kind",kind\)\.put\("at",at\)/);
 assert.match(open,/Base64\.URL_SAFE/);
 assert.match(open,/fragment\("sho-co-item-\$encoded"\)/);
 assert.match(open,/Intent\(Intent\.ACTION_VIEW,target\)/);
 assert.doesNotMatch(capture+open,/access_token|refresh_token|Authorization/);
 assert.doesNotMatch(w,/dispatchWidgetItem/);
});
