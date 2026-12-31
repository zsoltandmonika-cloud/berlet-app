#!/usr/bin/env python3
"""Stage an independently approved APK and owner grants, no network or private signing keys."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import xml.etree.ElementTree as ET

APP='hu.zsoltmonika.healthhubbridge'
SIGNER='1045e5cc520eded12ebdec76eaf946cda0888f8cbccc7a2cdfc62a6aec92eb1e'
A='{http://schemas.android.com/apk/res/android}'
MAX=120*1024*1024
UUID=re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$',re.I)
HASH=re.compile(r'^[a-f0-9]{64}$')
def require(value):
    if not value: raise ValueError('private OTA staging gate rejected')
def private_read(path,maximum):
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as f:
        s=os.fstat(f.fileno())
        require(stat.S_ISREG(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&0o077 and 0<s.st_size<=maximum)
        data=f.read(maximum+1)
        require(len(data)==s.st_size)
        return data
def stage(apk,grants_file,expected_sha,version,code,out,verify=subprocess.check_output):
    require(HASH.fullmatch(expected_sha) and re.fullmatch(r'\d+\.\d+\.\d+',version) and isinstance(code,int) and code>76)
    out=Path(out)
    require(out.is_absolute() and out.parent.resolve()==out.parent and not out.exists() and not out.is_symlink())
    parent=out.parent.stat()
    require(stat.S_ISDIR(parent.st_mode) and parent.st_uid==os.getuid() and not parent.st_mode&0o077)
    grants=json.loads(private_read(grants_file,8192))
    require(isinstance(grants,list) and 1<=len(grants)<=8 and all(isinstance(g,dict) and set(g)=={'ownerId','profile'} and isinstance(g['ownerId'],str) and UUID.fullmatch(g['ownerId']) and g['profile'] in ('z','m') for g in grants))
    raw=private_read(apk,MAX)
    require(len(raw)>=10000 and hashlib.sha256(raw).hexdigest()==expected_sha)
    with tempfile.TemporaryDirectory(prefix='.ota-staging-',dir=out.parent) as temp:
        prepared=Path(temp)/'release';prepared.mkdir(mode=0o700)
        candidate=prepared/'HH-One-private.apk'
        fd=os.open(candidate,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,'wb') as f:
            f.write(raw);f.flush();os.fsync(f.fileno())
        report=verify(['apksigner','verify','--verbose','--print-certs',str(candidate)],stderr=subprocess.DEVNULL,text=True)
        require(re.findall(r'^Signer #\d+ certificate SHA-256 digest: (\w+)$',report,re.M)==[SIGNER] and 'Verified using v2 scheme (APK Signature Scheme v2): true' in report)
        root=ET.fromstring(verify(['apkanalyzer','manifest','print',str(candidate)],stderr=subprocess.DEVNULL))
        require((root.get('package'),root.get(A+'versionCode'),root.get(A+'versionName'))==(APP,str(code),version))
        require(root.find('application').get(A+'debuggable','false')=='false' and root.find('application').get(A+'allowBackup')=='false')
        meta={'applicationId':APP,'version':version,'versionCode':code,'sha256':expected_sha,'signerSha256':SIGNER,'grants':grants}
        fd=os.open(prepared/'approved.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,'w') as f:
            json.dump(meta,f,separators=(',',':'));f.write('\n');f.flush();os.fsync(f.fileno())
        require(not out.exists() and not out.is_symlink())
        os.rename(prepared,out)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--apk',required=True);p.add_argument('--grants',required=True);p.add_argument('--sha256',required=True);p.add_argument('--version',required=True);p.add_argument('--code',required=True,type=int);p.add_argument('--out',required=True)
    a=p.parse_args()
    try: stage(a.apk,a.grants,a.sha256,a.version,a.code,a.out)
    except Exception: raise SystemExit('PRIVATE_OTA_STAGING_FAILED: no release approved')
    print('PRIVATE_OTA_STAGING_PASS: signed package, digest and private files verified; no deployment')
