'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const chrome=read(dir+'PremiumWidgetChrome.kt');
const renderer=read(dir+'ConnectOneLiveWidgetRenderer.kt');
const provider=read(dir+'ConnectOneWidgetProvider.kt');
const refresh=read(dir+'ConnectOneNativeRefresh.kt');
const gradle=read('app/build.gradle.kts');
const manifest=read('app/src/main/AndroidManifest.xml');
test('Build 75 is a versioned signed candidate, not an automatic OTA publish',()=>{
 assert.match(gradle,/versionCode = 75/);
 assert.match(gradle,/versionName = "0\.15\.48"/);
 assert.match(gradle,/hhSamsungIntegratedCandidate/);
 assert.match(manifest,/android:name="\.ConnectOneWidgetProvider"/);
 assert.match(manifest,/android:name="\.ConnectOneWidgetSettingsActivity"/);
});
test('Rosegold uses graphite and true dusty-rose accents, never bronze or copper',()=>{
 assert.match(chrome,/D9A8B8/);
 assert.match(chrome,/#171C25/);
 assert.match(chrome,/#252B36/);
 assert.match(chrome,/F0C9D7/);
 assert.doesNotMatch(chrome,/#E0B2A1|#AD7E70|#EDC0AE|#422C32|#C49A89/);
 assert.match(read('app/src/main/res/drawable/co_segment_rose_active.xml'),/D9A8B8/);
 assert.match(read('app/src/main/res/drawable/co_day_selected_rose.xml'),/D9A8B8/);
});
test('Silver / Platinum uses cool graphite, steel and platinum highlights',()=>{
 assert.match(chrome,/#D5DEE8/);
 assert.match(chrome,/#151C25/);
 assert.match(chrome,/#26313D/);
 assert.match(chrome,/E6EDF5/);
 assert.match(read('app/src/main/res/drawable/co_segment_platinum_active.xml'),/#D8E1EA/);
 assert.match(read('app/src/main/res/drawable/co_day_selected.xml'),/#D5DEE8/);
});
test('profile theme is applied consistently to count, list, selected date and important markers',()=>{
 assert.match(chrome,/co_premium_pill_rose/);
 assert.match(chrome,/setBackgroundColor",Color.TRANSPARENT/);
 assert.match(renderer,/co_day_selected_rose/);
 assert.match(renderer,/PremiumWidgetChrome\.accent\(profile=="m"\)/);
 assert.match(read('app/src/main/res/drawable/co_premium_pill_rose.xml'),/D9A8B8/);
 assert.match(read('app/src/main/res/drawable/co_premium_list_rose.xml'),/D9A8B8/);
});
test('provider colors remain distinct and untouched legacy defaults migrate once',()=>{
 assert.match(provider,/private val defaultColors = listOf\("#EA4335", "#0078D4", "#7B61A8", "#34A853", "#64748B"\)/);
 assert.match(provider,/legacyDefaultColors/);
 assert.match(provider,/widgetGoldenStandardV3/);
 assert.match(provider,/accountColors=if\(config\.accountColors==legacyDefaultColors\)defaultColors else config\.accountColors/);
});
test('Mail, Monthly and Agenda modes and the authenticated native refresh path remain intact',()=>{
 for(const marker of ['"Naptár – Havi"','"Naptár – Agenda"','"Levelezés"'])assert.ok(provider.includes(marker),marker);
 assert.match(refresh,/https:\/\/sho-connect-one\.duckdns\.org\/connect-one\/v1\/connections/);
 assert.match(refresh,/nativeWidgetRequest/);
 assert.match(refresh,/put\("version",2\)/);
 assert.match(provider,/ConnectOneNativeRefresh\.scheduleAfterSettings/);
});
test('no new provider permission, backend or credential path is introduced',()=>{
 assert.match(manifest,/android\.permission\.BIND_APPWIDGET/);
 assert.match(refresh,/AES\/GCM\/NoPadding/);
 assert.match(refresh,/setRequestProperty\("Authorization","Bearer "\+secret\)/);
 assert.doesNotMatch(refresh,/supabase|oauth|mail-write|sendMessage/);
});

test('Native compact geometry has density-independent corners and retained profile/account permissions',()=>{
 const layout=read('app/src/main/res/layout/connect_one_widget.xml');
 const row=read('app/src/main/res/layout/connect_one_widget_row.xml');
 assert.match(chrome,/val radius=5f/);
 assert.doesNotMatch(chrome,/val radius=.*density/);
 assert.match(layout,/android:padding="5dp"/);
 assert.match(row,/android:minHeight="45dp"/);
 assert.match(layout,/co_widget_ruby_envelope/);
 assert.match(provider,/co_widget_mail_icon,if\(cfg.type in listOf\(0,3\)\)/);
 assert.match(renderer,/cfg.titles&&options.details/);
 assert.match(renderer,/putExtra\("co_profile",profile\)/);
 for(const name of ['co_premium_list','co_premium_list_rose','co_premium_pill','co_premium_pill_rose'])assert.match(read('app/src/main/res/drawable/'+name+'.xml'),/android:radius="4dp"/);
});

test('approved reference uses a single outer frame, visible metallic sweep and actual separators',()=>{
 const layout=read('app/src/main/res/layout/connect_one_widget.xml');
 const row=read('app/src/main/res/layout/connect_one_widget_row.xml');
 assert.match(chrome,/cubicTo\(238f,100f,295f,31f,359f,3f\)/);
 assert.match(layout,/co_widget_mark/);
 assert.match(layout,/co_widget_kind/);
 assert.match(layout,/co_widget_separator/);
 assert.match(row,/co_row_separator/);
 assert.match(renderer,/setImageViewBitmap\(R.id.co_row_separator,PremiumWidgetChrome.separator/);
 assert.match(renderer,/PremiumWidgetChrome.premiumMonogram/);
 assert.match(layout,/android:dividerHeight="0dp" android:background="@android:color\/transparent"/);
});

test('Quattro preserves centered account chips and a dedicated final active row',()=>{
 const chip=read('app/src/main/res/layout/co_premium_chip.xml');
 assert.match(chip,/android:layout_weight="1"/);
 assert.match(chip,/android:gravity="center"/);
 assert.match(renderer,/entries\.filterNot \{ it\.id == active\.id \}\.chunked\(4\) \+ listOf\(listOf\(active\)\)/);
});
test('Native logo rendering uses only bundled exact-domain bitmaps and existing consent',()=>{
 const brands=read(dir+'ConnectOneWidgetBrands.kt');
 assert.match(renderer,/cfg\.titles&&options\.details\)ConnectOneWidgetBrands\.bitmap/);
 assert.match(brands,/c\.assets\.open/);
 assert.doesNotMatch(brands,/https?:\/\/|URLConnection/);
 assert.match(brands,/menedzserpraxis\.hu/);
 assert.match(refresh,/put\("showBrands",true\)/);
});
test('Calendar overlays remain separate from provider item identity',()=>{
 assert.match(renderer,/snapshot\.calendarDecorations/);
 assert.match(renderer,/calendarDecorations\.filter/);
 assert.match(renderer,/r\.itemId!=null&&r\.provider!=null&&r\.connectionId!=null/);
 assert.match(refresh,/put\("showCalendarDecorations",true\)/);
});
test('Widget home and item launch target the installed SHO activity, not external browser',()=>{
 const activity=read(dir+'Sh9WebActivity.kt');
 assert.match(provider,/val home=Intent\(c,Sh9WebActivity::class\.java\)/);
 assert.match(provider,/val rowIntent=Intent\(c,Sh9WebActivity::class\.java\)/);
 assert.match(activity,/widgetDestination\(target,pendingWidgetItem\)\?\.let\{web\?\.loadUrl\(it\)\}/);
 assert.doesNotMatch(activity,/openWidgetInBrowser/);
});

test('refresh clears each widget once per network batch and retains profile and lease checks',()=>{
 const body=refresh.split('fun refresh(c:Context)')[1].split('class ConnectOneRefreshWorker')[0];
 assert.equal((body.match(/lockAll\(c\)/g)||[]).length,1);
 assert.match(body,/lease\(c\)==currentLease && owner\(c\)==profile/);
 assert.match(body,/configs\.getString\("widget:\$id",null\)==cfg\.encode\(\)/);
 assert.match(body,/PremiumWidgetOptions\.read\(c,id,profile\)==options/);
 assert.match(body,/profile,result\.snapshot,diagnostic=result\.code/);
 assert.doesNotMatch(body,/ids\.drop\(12\).*render/);
 for(const code of ['AUTH','LIMIT','SERVER','REQUEST','DATA','LEASE','NETWORK']){
  assert.ok(refresh.includes('CO-WIDGET-'+code));
  assert.ok(provider.includes('CO-WIDGET-'+code));
 }
 assert.match(provider,/if\(snapshot==null&&diagnostic in setOf/);
 assert.doesNotMatch(body,/putString\(/);
});
