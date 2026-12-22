'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir='app/src/samsungDirectPilot/kotlin/hu/zsoltmonika/healthhubbridge/';
const collector=read(dir+'SamsungWellnessCollector.kt');
const manual=read(dir+'SamsungHealthDirectPilot.kt');
const background=read(dir+'SamsungDirectBackgroundSync.kt');
const main=read('app/src/main/java/hu/zsoltmonika/healthhubbridge/MainActivity.kt');
test('direct SDK restores all four wellness sources and separate read permissions',()=>{
 for(const type of ['SLEEP','ENERGY_SCORE','BLOOD_OXYGEN','SKIN_TEMPERATURE']) assert.match(collector,new RegExp('Permission.of\\(DataTypes\\.'+type+', AccessType.READ\\)'));
 assert.match(collector,/DataType.SleepType.SLEEP_SCORE/);
 assert.match(collector,/DataType.EnergyScoreType.ENERGY_SCORE/);
 assert.match(collector,/DataType.SleepType.Associates.BLOOD_OXYGEN/);
 assert.match(collector,/DataType.SleepType.Associates.SKIN_TEMPERATURE/);
 for(const field of ['samsungSleepSessions','samsungEnergyScores','samsungNightOxygen','samsungNightSkinTemperature']) assert.ok(collector.includes(field));
 assert.match(manual,/SamsungWellnessCollector.readPermissions/);
 assert.match(manual,/store.requestPermissions\(missing, activity\)/);
 assert.match(manual,/SamsungWellnessCollector.read\(store, today\)/);
 assert.match(background,/SamsungWellnessCollector.read\(store, today\)/);
 assert.doesNotMatch(background,/store\.requestPermissions\(/);
});
test('both writers merge wellness into owner-bound direct exports and verify cloud persistence',()=>{
 for(const writer of [manual,background]){
  assert.match(writer,/SamsungWellnessCollector.mergeInto/);
  assert.match(writer,/device_owner_profile/);
  assert.match(writer,/samsung-health.json/);
  assert.match(writer,/downloadTextOrNull/);
  assert.match(writer,/Samsung Dropbox feltöltés nem igazolt/);
 }
 assert.match(collector,/if \(fresh == null \|\| fresh.length\(\) == 0\) return old/);
 assert.match(collector,/samsungWellnessReadAt/);
 assert.match(background,/getInt\("\$\{KEY_INTERVAL_HOURS\}_\$owner", 1\)/);
 assert.match(background,/wellnessNow - lastWellness >= 60L \* 60L \* 1000L/);
 assert.match(main,/getMethod\("reconcileHourlyDefault"/);
 assert.match(main,/"setIntervalHours"/);
 assert.match(read('app/build.gradle.kts'),/versionCode = (?:55|56|57)\s+versionName = "0.15.(?:28|29|30)"/);
});
