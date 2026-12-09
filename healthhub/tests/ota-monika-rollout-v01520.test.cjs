'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');
const { execFileSync } = require('node:child_process');
// Release evidence is pinned to immutable commits, not the current source checkout.
const archived = (revision, p) => execFileSync('git', ['show', revision + ':healthhub/' + p], {cwd: __dirname, encoding: 'utf8'});
const historicalRelease = '79192616f8be78a1958315bed00322950d65223b';
const manifest = JSON.parse(archived(historicalRelease, 'data/bridge-ota.json'));
const gradle = archived(historicalRelease, 'android-bridge/app/build.gradle.kts');
const native = read('android-bridge/app/src/main/java/hu/zsoltmonika/healthhubbridge/OtaUpdateManager.kt');

test('Historical 0.15.20 release offered the same immutable signed APK to both owners', () => {
  assert.equal(manifest.schema, 'healthhub.connect.ota/1');
  assert.equal(manifest.channel, 'signed-release');
  assert.equal(manifest.applicationId, 'hu.zsoltmonika.healthhubbridge');
  assert.equal(manifest.version, '0.15.20');
  assert.equal(manifest.versionCode, 47);
  assert.deepEqual(manifest.rolloutProfiles, ['zsolt', 'monika']);
  assert.equal(manifest.downloadUrl, 'https://github.com/zsoltandmonika-cloud/berlet-app/releases/download/healthhub-connect-ota-v0.15.20/HealthHub-Connect-v0.15.20-ota.apk');
  assert.equal(manifest.sha256, '5c416b11cc61d660d84f6d8d0a1db5eab9c6507adef85c6a11efb4f40f43cd45');
  assert.match(gradle, /versionCode = 47/);
  assert.match(gradle, /versionName = "0\.15\.20"/);
});
test('Both owner eligibility and integrity verification remain enforced on Android', () => {
  assert.match(native, /rolloutProfiles/);
  assert.match(native, /profiles\.optString\(it\) == owner/);
  assert.match(native, /code <= BuildConfig\.VERSION_CODE/);
  assert.match(native, /if \(actual != candidate\.sha256\) error/);
  assert.match(native, /android\.permission\.POST_NOTIFICATIONS|Manifest\.permission\.POST_NOTIFICATIONS/);
  assert.doesNotMatch(native, /PackageInstaller\.SessionParams|\.commit\(\)/);
});

test('Current OTA matches the approved 0.15.28 build55 release evidence, not the older main checkout', () => {
  const live = JSON.parse(read('data/bridge-ota.json'));
  const approved = JSON.parse(archived('b304f7a121d37d137141e965bc5961ca1a04652b', 'data/bridge-ota.json'));
  // The candidate source is on a divergent history, so a normal main checkout
  // may not contain that commit. The approved promotion workflow records it.
  const promotion = execFileSync('git', ['show', 'b304f7a121d37d137141e965bc5961ca1a04652b:.github/workflows/hh-one-01528-wellness-both-ota.yml'], {cwd: __dirname, encoding: 'utf8'});
  assert.deepEqual(live, approved);
  assert.equal(live.schema, 'healthhub.connect.ota/1');
  assert.equal(live.channel, 'signed-release');
  assert.equal(live.applicationId, 'hu.zsoltmonika.healthhubbridge');
  assert.equal(live.version, '0.15.28');
  assert.equal(live.versionCode, 55);
  assert.deepEqual(live.rolloutProfiles, ['zsolt', 'monika']);
  assert.equal(live.downloadUrl, 'https://github.com/zsoltandmonika-cloud/berlet-app/releases/download/healthhub-connect-ota-v0.15.28/HealthHub-Connect-v0.15.28-ota.apk');
  assert.equal(live.sha256, 'fb6ddc6a5d7219cae21ae5e1ee0f44fe13378010eb849f651e9b302a599d4451');
  assert.ok(promotion.includes('SOURCE_HEAD: "11f0c6ee7559b0c5380c4dce2370e59f8fb8510b"'));
  assert.ok(promotion.includes('VERSION: "0.15.28"'));
  assert.ok(promotion.includes('CODE: "55"'));
  assert.ok(promotion.includes("versionCode='55'"));
  assert.ok(promotion.includes("versionName='0.15.28'"));
  assert.ok(promotion.includes('test "$NEW_CERT" = "$OLD_CERT"'));
  assert.ok(promotion.includes('test "$NEW_CERT" = "$SIGNER_SHA"'));
  // This is a manifest/source provenance check, not a new APK signature verification.
});
