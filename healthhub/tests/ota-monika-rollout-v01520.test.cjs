'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');
const manifest = JSON.parse(read('data/bridge-ota.json'));
const gradle = read('android-bridge/app/build.gradle.kts');
const native = read('android-bridge/app/src/main/java/hu/zsoltmonika/healthhubbridge/OtaUpdateManager.kt');

test('Monika and Zsolt receive exactly the same verified immutable signed APK', () => {
  require('./ota-signed-baseline-contract.cjs').verifyPublishedBaseline(gradle,manifest);
  assert.deepEqual(manifest.rolloutProfiles, ['zsolt','monika']);
});
test('Both owner eligibility and integrity verification remain enforced on Android', () => {
  assert.match(native, /rolloutProfiles/);
  assert.match(native, /profiles\.optString\(it\) == owner/);
  assert.match(native, /code <= BuildConfig\.VERSION_CODE/);
  assert.match(native, /if \(actual != candidate\.sha256\) error/);
  assert.match(native, /android\.permission\.POST_NOTIFICATIONS|Manifest\.permission\.POST_NOTIFICATIONS/);
  assert.doesNotMatch(native, /PackageInstaller\.SessionParams|\.commit\(\)/);
});
