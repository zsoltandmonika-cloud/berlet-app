'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const dir='app/src/main/java/hu/zsoltmonika/healthhubbridge/';
const snapshot=read(dir+'ConnectOneLiveSnapshot.kt');
const refresh=read(dir+'ConnectOneNativeRefresh.kt');
const renderer=read(dir+'ConnectOneLiveWidgetRenderer.kt');
const gradle=read('app/build.gradle.kts');
const unit=read('app/src/test/java/hu/zsoltmonika/healthhubbridge/ConnectOneLiveSnapshotTest.kt');
test('Build 70 uses the existing paired-device secret for the narrow metadata endpoint',()=>{
 assert.match(refresh,/CALENDAR_LABELS_ENDPOINT/);
 assert.match(refresh,/setRequestProperty\("Authorization","Bearer "\+secret\)/);
 assert.match(refresh,/fetchCalendarLabels\(profile,secret,cfg\.titles,options\.details\)/);
 assert.match(refresh,/if\(parsed\.version<2\|\|cfg\.type==0\)return parsed/);
 assert.doesNotMatch(refresh.slice(refresh.indexOf('private fun fetchCalendarLabels'),refresh.indexOf('fun refresh')),/setRequestProperty\("Origin"/);
});
test('calendar metadata is strict, profile-bound and contains no provider content',()=>{
 assert.match(snapshot,/parseCalendarLabels/);
 assert.match(snapshot,/event_start/);
 assert.match(snapshot,/assigned_to/);
 assert.match(snapshot,/withCalendarLabels/);
 assert.match(unit,/widgetCalendarLabelsAreProfileBoundAndValidated/);
 assert.match(unit,/monthDotsPreferPerEventColorsWhenEveryEventIsTagged/);
});
test('agenda rows use the saved event color and display the assigned person/category',()=>{
 assert.match(renderer,/snapshot\.calendarLabels\.firstOrNull/);
 assert.match(renderer,/eventLabel\?\.color\?:r\.color/);
 assert.match(renderer,/eventLabel\?\.assignedTo/);
 assert.match(renderer,/eventLabel\?\.let/);
 assert.match(renderer,/it\.label\.isNotBlank/);
});
test('the widget pairing lease and Android permission set remain unchanged',()=>{
 assert.match(refresh,/private fun lease/);
 assert.match(refresh,/private fun decrypt/);
 assert.doesNotMatch(refresh,/preparePairing\(c\).*fetchCalendarLabels|finishPairing\(c\).*fetchCalendarLabels/);
 const old=fs.readFileSync(path.resolve(__dirname,'..','app/src/main/AndroidManifest.xml'),'utf8');
 assert.match(old,/android.permission.INTERNET/);
});
test('candidate is Build 70 / 0.15.43',()=>{
 assert.match(gradle,/versionCode = 70/);
 assert.match(gradle,/versionName = "0\.15\.43"/);
});
