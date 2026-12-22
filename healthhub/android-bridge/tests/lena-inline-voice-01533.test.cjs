'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const inline=read(dir+'LenaWidgetInlineActivity.java');
const quick=read(dir+'LenaWidgetQuickActivity.java');
const main=read(dir+'MainActivity.kt');
const surface=read(dir+'LenaWidgetSurface.java');
const settings=read(dir+'LenaWidgetSettingsActivity.java');
test('owner opt-in, exact native admin route and fallback',()=>{
 for(const marker of ['getBoolean("enabled",false)','setEnabled(this,false)','new Intent(this,LenaWidgetQuickActivity.class)','setNegativeButton("Eredeti panel"'])assert.ok(inline.includes(marker),marker);
 assert.ok(quick.includes('LenaWidgetInlineActivity.setEnabled(this,true)'));
 assert.ok(quick.includes('LenaWidgetInlineActivity.showCalibration'));
 assert.ok(settings.includes('LenaWidgetInlineActivity.showCalibration'));
 for(const marker of ['deviceOwnerProfile() != "zsolt"','if (LenaWidgetInlineActivity.enabled(this))','startActivity(Intent(this, LenaWidgetQuickActivity::class.java))','healthhubconnect://settings?voice=layout','healthhubconnect://settings?voice=widget'])assert.ok(main.includes(marker),marker);
});
test('bounded local appearance, transparent default, real widget, no global overlay',()=>{
 for(const marker of ['SIZE=46, MIN_SIZE=32, MAX_SIZE=96','new LenaWidgetSurface(this,slot,width,height)','i.minWidth<=width&&i.minHeight<=height','Gravity.BOTTOM|Gravity.RIGHT','a.width=dp(width);a.height=dp(height)','FLAG_DIM_BEHIND','slot.setBackgroundColor(Color.TRANSPARENT)','setFinishOnTouchOutside(true)','surface.pause()','slot.getVisibility()!=View.VISIBLE)fallback()','bg.setCornerRadius(dp(radius))','showCalibration(this,this::recreate,this::fallback)','if(!fits(a,w,h))','e.apply();dialog.dismiss();applied.run()'])assert.ok(inline.includes(marker),marker);
 for(const key of ['x','y','width','height','opacity','radius','theme'])assert.ok(inline.includes('"'+key+'"'),key);
 assert.ok(surface.includes('this(activity,slot,0,0)'));
 assert.ok(surface.includes('if(info.minWidth>compactWidthDp||info.minHeight>compactHeightDp)return;'));
 assert.ok(surface.includes('width=compactWidthDp;height=compactHeightDp;'));
 for(const marker of ['TYPE_APPLICATION_OVERLAY','performClick','PendingIntent','RECORD_AUDIO','getUserMedia','AccessibilityService','setClipBounds'])assert.ok(!inline.includes(marker),marker);
 assert.ok(read('app/src/main/AndroidManifest.xml').includes('android:name=".LenaWidgetInlineActivity" android:exported="false" android:enableOnBackInvokedCallback="false"'));
});
