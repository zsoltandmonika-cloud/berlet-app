'use strict';
// A published integrated signed artifact is not the main checkout's debug APK.
// Never treat a lower local version as an approved OTA candidate.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const repo=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(repo,p),'utf8');
const proof=require('./ota-signed-baseline-v01528.json');
function verifyPublishedBaseline(gradle,manifest){
 const code=Number(gradle.match(/versionCode\s*=\s*(\d+)/)?.[1]);
 const version=gradle.match(/versionName\s*=\s*"([^"]+)"/)?.[1];
 assert.ok(Number.isInteger(code)&&code>0);
 assert.match(version,/^0\.15\.\d+$/);
 assert.match(gradle,/applicationId = "hu\.zsoltmonika\.healthhubbridge"/);
 assert.equal(manifest.applicationId,'hu.zsoltmonika.healthhubbridge');
 assert.equal(manifest.schema,'healthhub.connect.ota/1');
 assert.equal(manifest.channel,'signed-release');
 assert.match(manifest.sha256,/^[a-f0-9]{64}$/);
 assert.ok(Number.isInteger(manifest.versionCode)&&manifest.versionCode>0);
 assert.match(manifest.version,/^0\.15\.\d+$/);
 assert.equal(manifest.downloadUrl,'https://github.com/zsoltandmonika-cloud/berlet-app/releases/download/healthhub-connect-ota-v'+manifest.version+'/HealthHub-Connect-v'+manifest.version+'-ota.apk');
 if(code>=manifest.versionCode){
  if(code===manifest.versionCode)assert.equal(version,manifest.version);
  return;
 }
 // Only this independently verified historical promotion can explain the
 // lower debug/source version. An unknown newer manifest must fail closed.
 for(const k of ['version','versionCode','applicationId','sha256'])assert.equal(manifest[k],proof[k],'Published artifact provenance '+k);
 const promotion=read('.github/workflows/hh-one-01528-wellness-both-ota.yml');
 assert.ok(promotion.includes('SOURCE_HEAD: "'+proof.sourceCommit+'"'));
 assert.ok(promotion.includes('SOURCE_RUN: "'+proof.sourceRun+'"'));
 assert.ok(promotion.includes('VERSION: "'+proof.version+'"'));
 assert.ok(promotion.includes('CODE: "'+proof.versionCode+'"'));
 assert.match(promotion,/test "\$NEW_CERT" = "\$OLD_CERT"/);
 assert.match(promotion,/test "\$NEW_CERT" = "\$SIGNER_SHA"/);
 assert.match(promotion,/test "\$\(sha256sum "\$RUNNER_TEMP\/sc-published\/\$APK" \| cut -d' ' -f1\)" = "\$PILOT_SHA"/);
 const generic=read('.github/workflows/healthhub-connect-ota-release.yml');
 assert.match(generic,/Generic OTA release workflow is not approved to advance Samsung v0\.15\.21 or newer\."\s*\n\s*exit 1/);
 assert.match(generic,/versionCode"\]\)'\)" -ge 48/);
 assert.match(generic,/OTA version code must increase over the manifest baseline/);
 assert.match(gradle,/Samsung integrated candidate requires the existing HH One OTA signing credentials/);
 console.log('Published signed baseline verified against recorded promotion; local source is NOT an OTA release candidate:',code,'<',manifest.versionCode);
}
module.exports={verifyPublishedBaseline};
