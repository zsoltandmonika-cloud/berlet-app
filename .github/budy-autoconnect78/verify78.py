"""Verify the single signed successor against the original approved baseline.
No APK contents, private Firebase values or credentials are logged.
"""
import hashlib
import json
import subprocess
import sys
import zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'private-ota-batch'))
from check_signed import assets,defined_classes,MARKERS,read_apk,A,PACKAGE,SIGNER,require,check_media
from budy_autoconnect_manifest import compare_autoconnect
SOURCE='b671de64af75cd42f118c6c3cfd437a03e556c35'
def validate():
    base,apk,resources,output=map(Path,sys.argv[1:])
    require(hashlib.sha256(base.read_bytes()).hexdigest()=='acf0674c9604f58117ddbc3b1df06e460df9cdf5ce035fe11ee28a027d5ddbf1','baseline digest')
    roots=[read_apk(p,True) for p in (base,apk)]
    for p,r,code,version in zip((base,apk),roots,('75','78'),('0.15.48','0.15.51')):
        require((r.get('package'),r.get(A+'versionCode'),r.get(A+'versionName'))==(PACKAGE,code,version),'identity/version')
        require(r.find('application').get(A+'debuggable','false')=='false','debuggable')
        require(r.find('application').get(A+'allowBackup')=='false','backup')
        require(r.find('uses-sdk').get(A+'minSdkVersion')=='29' and r.find('uses-sdk').get(A+'targetSdkVersion')=='35','SDK')
        v=subprocess.check_output(['apksigner','verify','--verbose',str(p)],stderr=subprocess.DEVNULL,text=True)
        require('Verified using v2 scheme (APK Signature Scheme v2): true' in v,'v2 signer')
        subprocess.run(['zipalign','-c','4',str(p)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
    compare_autoconnect(*roots)
    with zipfile.ZipFile(base) as z: original=assets(z)
    require(len([n for n in original if n.endswith('.png')])>=20,'baseline widget assets')
    require(apk.stat().st_size>base.stat().st_size*.70,'truncated APK')
    with zipfile.ZipFile(apk) as z:
        require(z.testzip() is None and assets(z)==original,'widget assets or ZIP integrity')
        dex=b''.join(z.read(n) for n in z.namelist() if n.startswith('classes') and n.endswith('.dex'))
        for marker in MARKERS+(b'PrivateOtaBridge',b'private-ota-download',b'BudyAutoConnectBridge',b'BudyFirebaseAutoConnector',b'budy-auto-ready'):
            require(marker in dex,'required native feature marker')
        classes=defined_classes(z)
        expected={'Lhu/zsoltmonika/healthhubbridge/'+name+';' for name in ('BudyFirebaseService','BudyFirebasePairingActivity','BudyAutoConnectBridge','BudyFirebaseAutoConnector')}
        require(expected.issubset(classes),'BUDY AutoConnect class definitions')
    check_media(apk,resources)
    receipt={'applicationId':PACKAGE,'signerSha256':SIGNER,'sourceCommit':SOURCE,'versionCode':78,'version':'0.15.51','sha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'size':apk.stat().st_size,'releaseState':'signed-private-candidate-not-live'}
    output.write_text(json.dumps(receipt,indent=2)+'\n')
    print('PASS: original signer, successor version, strict manifest, preserved native features and approved private resources.')
if __name__=='__main__':
    try: validate()
    except Exception: sys.exit('STOP: signed successor verification failed; no APK exported.')
