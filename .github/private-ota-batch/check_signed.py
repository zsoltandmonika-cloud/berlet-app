"""Verify the exact signed pair against approved Build 75. No private contents logged."""
import collections
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

sys.path.insert(0,str(Path('healthhub/android-bridge/scripts').resolve()))
from budy_manifest import read_apk,compare,canonical,A,PACKAGE,SIGNER
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'budy76'))
from check_release import check_media

MARKERS=(b'SamsungHealthDirectPilot',b'SamsungDirectBackgroundSync',b'com/samsung/android/sdk/health/data',b'FamilyGuardNativeRelay',b'ScNativeContacts',b'SamsungWellnessCollector',b'samsungSleepSessions',b'samsungEnergyScores',b'samsungNightOxygen',b'samsungNightSkinTemperature',b'LenaWidgetSettingsActivity',b'LenaWidgetQuickActivity',b'LenaWidgetInlineActivity',b'VoiceLayoutSync',b'ConnectOneWidgetProvider',b'ConnectOneLiveSnapshot',b'ConnectOneLiveWidgetRenderer',b'ConnectOneRefreshWorker',b'PremiumWidgetChrome',b'PremiumWidgetAvatar',b'PremiumWidgetOptions',b'PremiumWidgetFormat',b'WidgetLocale',b'sho-co-item-')
def require(x,message):
    if not x: raise ValueError(message)
def permissions(root):
    return collections.Counter((x.tag,tuple(sorted(x.attrib.items()))) for x in root if x.tag.startswith(('uses-permission','permission')))
def assets(z):
    return {n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if n.startswith('assets/co-widget-brands/') and not n.endswith('/')}
def defined_classes(z):
    import struct
    found=set()
    def uleb(data,pos):
        value=0;shift=0
        while True:
            b=data[pos];pos+=1;value|=(b&0x7f)<<shift
            if b<0x80:return value,pos
            shift+=7
            require(shift<=28,'invalid dex ULEB128')
    for name in z.namelist():
        if not re.fullmatch(r'classes(?:[2-9]|[1-9][0-9]+)?\.dex',name): continue
        data=z.read(name)
        require(len(data)>=0x70 and data[:4]==b'dex\n' and struct.unpack_from('<I',data,0x24)[0]==0x70,'invalid DEX header')
        string_count,string_off=struct.unpack_from('<II',data,0x38)
        type_count,type_off=struct.unpack_from('<II',data,0x40)
        class_count,class_off=struct.unpack_from('<II',data,0x60)
        require(string_count<2000000 and type_count<1000000 and class_count<1000000,'DEX table bounds')
        require(string_off+string_count*4<=len(data) and type_off+type_count*4<=len(data) and class_off+class_count*32<=len(data),'DEX table outside file')
        strings=[]
        for i in range(string_count):
            off=struct.unpack_from('<I',data,string_off+i*4)[0]
            _,pos=uleb(data,off)
            end=data.find(b'\0',pos)
            require(end>=pos,'invalid DEX string')
            strings.append(data[pos:end].decode('ascii',errors='ignore'))
        types=[struct.unpack_from('<I',data,type_off+i*4)[0] for i in range(type_count)]
        for i in range(class_count):
            idx=struct.unpack_from('<I',data,class_off+i*32)[0]
            require(idx<len(types) and types[idx]<len(strings),'invalid DEX class index')
            found.add(strings[types[idx]])
    require(bool(found),'no DEX class definitions parsed')
    return found
def gate(name):
    Path(os.environ['RUNNER_TEMP'],'private-ota-verify-gate').write_text(name+'\n')
def validate():
    gate('baseline-digest')
    base,bridge,budy,resources,output=map(Path,sys.argv[1:])
    require(hashlib.sha256(base.read_bytes()).hexdigest()=='acf0674c9604f58117ddbc3b1df06e460df9cdf5ce035fe11ee28a027d5ddbf1','original Build75 digest')
    gate('manifest-read-and-signer')
    roots=[read_apk(p,True) for p in (base,bridge,budy)]
    for p,r,code,version in zip((base,bridge,budy),roots,('75','76','77'),('0.15.48','0.15.49','0.15.50')):
        gate('identity-'+code)
        require((r.get('package'),r.get(A+'versionCode'),r.get(A+'versionName'))==(PACKAGE,code,version),'package/version gate')
        require(r.find('application').get(A+'debuggable','false')=='false','debuggable')
        require(r.find('application').get(A+'allowBackup')=='false','backup')
        require(r.find('uses-sdk').get(A+'minSdkVersion')=='29' and r.find('uses-sdk').get(A+'targetSdkVersion')=='35','SDK gate')
        gate('v2-'+code)
        v=subprocess.check_output(['apksigner','verify','--verbose',str(p)],stderr=subprocess.DEVNULL,text=True)
        require('Verified using v2 scheme (APK Signature Scheme v2): true' in v,'v2 signer')
        gate('alignment-'+code)
        subprocess.run(['zipalign','-c','4',str(p)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
    gate('bridge-application')
    require(canonical(roots[0].find('application'))==canonical(roots[1].find('application')),'bridge application/component delta')
    gate('bridge-permissions')
    require(permissions(roots[0])==permissions(roots[1]),'bridge permission delta')
    gate('budy-manifest')
    compare(roots[0],roots[2],False)
    gate('baseline-widget-assets')
    with zipfile.ZipFile(base) as z: original=assets(z)
    require(len([n for n in original if n.endswith('.png')])>=20,'baseline widget assets')
    for p,has_budy in ((bridge,False),(budy,True)):
        gate('size-'+('budy' if has_budy else 'bridge'))
        require(p.stat().st_size>base.stat().st_size*.70,'truncated APK')
        with zipfile.ZipFile(p) as z:
            gate('widget-assets-'+('budy' if has_budy else 'bridge'))
            require(z.testzip() is None and assets(z)==original,'widget assets or ZIP integrity')
            dex=b''.join(z.read(n) for n in z.namelist() if n.startswith('classes') and n.endswith('.dex'))
            gate('feature-markers-'+('budy' if has_budy else 'bridge'))
            for marker in MARKERS+(b'PrivateOtaBridge',b'private-ota-download'):
                require(marker in dex,'existing/native OTA feature marker')
            gate('budy-marker-'+('budy' if has_budy else 'bridge'))
            classes=defined_classes(z)
            budy_classes={'Lhu/zsoltmonika/healthhubbridge/BudyFirebaseService;','Lhu/zsoltmonika/healthhubbridge/BudyFirebasePairingActivity;'}
            if has_budy:
                require(budy_classes.issubset(classes),'Budy class definitions missing')
            else:
                require(budy_classes.isdisjoint(classes),'Budy class definition leaked into bridge build')
        if not has_budy:
            gate('bridge-private-resource-exclusion')
            dump=subprocess.check_output(['aapt2','dump','resources',str(p)],stderr=subprocess.DEVNULL,text=True)
            require(not re.search(r'(?m)^\s*resource\s+0x[0-9a-fA-F]+\s+(?:raw/budy_mail_chime_loud|drawable/budy_postman|string/(?:google_app_id|google_api_key|gcm_defaultSenderId|project_id))(?:\s|$)',dump),'private resource in bridge')
    gate('budy-private-resource-integrity')
    check_media(budy,resources)
    gate('receipt')
    receipt={'applicationId':PACKAGE,'signerSha256':SIGNER,'candidates':[{'versionCode':code,'version':version,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'size':p.stat().st_size} for p,code,version in ((bridge,76,'0.15.49'),(budy,77,'0.15.50'))]}
    output.write_text(json.dumps(receipt,indent=2)+'\n')
    print('PASS: exact signer, versions, manifest, original feature and private-resource gates for both candidates.')
if __name__=='__main__':
    try: validate()
    except Exception: sys.exit('STOP: signed batch verification failed; no APK exported.')
