"""Offline checks. Suppress client data and diagnostic output on failure."""
import sys
import subprocess
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

def check_media(apk, resources):
    with zipfile.ZipFile(apk) as z:
        if any(Path(n).name in {'google-services.json','budy_firebase.xml','Budy_Android_Assets.zip'} for n in z.namelist()):
            raise ValueError()
        for relative in ['raw/budy_mail_chime_loud.wav','drawable-nodpi/budy_postman.webp']:
            source = resources / relative
            entry, = [n for n in z.namelist() if n.startswith('res/') and Path(n).name == source.name]
            if z.read(entry) != source.read_bytes():
                raise ValueError()
        fields = ET.parse(resources/'values/budy_firebase.xml').getroot()
        if len(fields) != 4:
            raise ValueError()
        for field in fields:
            value = subprocess.check_output(['apkanalyzer','resources','value','--config','default',
                '--type','string','--name',field.attrib['name'],apk],stderr=subprocess.DEVNULL,text=True)
            if value.strip().strip('"') != field.text:
                raise ValueError()

def check_base(path):
    sys.path.insert(0,str(Path('healthhub/android-bridge/scripts').resolve()))
    from budy_manifest import read_apk, PACKAGE, A
    root = read_apk(path,True)
    if (root.get('package'),root.get(A+'versionCode'),root.get(A+'versionName')) != (PACKAGE,'75','0.15.48'):
        raise ValueError()

if __name__ == '__main__':
    try:
        if len(sys.argv)==2:
            check_base(Path(sys.argv[1]))
        else:
            check_media(Path(sys.argv[1]),Path(sys.argv[2]))
    except Exception:
        sys.exit('STOP: APK identity or packaged private inputs failed verification.')
