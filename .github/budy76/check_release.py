"""Offline checks. Suppress client data and diagnostic output on failure."""
import re
import sys
import subprocess
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

STRINGS = {'google_app_id', 'google_api_key', 'project_id', 'gcm_defaultSenderId'}
MEDIA = {
    'raw/budy_mail_chime_loud': ('raw/budy_mail_chime_loud.wav', {''}),
    'drawable/budy_postman': ('drawable-nodpi/budy_postman.webp', {'nodpi', 'nodpi-v4'}),
}


def compiled_values(apk):
    # AGP shortens release ZIP paths. Follow the same resource names as the app,
    # and reject duplicate definitions or configuration-specific overrides.
    dump = subprocess.check_output(['aapt2', 'dump', 'resources', apk],
                                   stderr=subprocess.DEVNULL, text=True)
    if re.findall(r'^Package name=(\S+)', dump, re.M) != ['hu.zsoltmonika.healthhubbridge']:
        raise ValueError()
    wanted = set(MEDIA) | {'string/' + name for name in STRINGS}
    values = {}
    current = None
    for line in dump.splitlines():
        line = line.strip()
        if line.startswith(('resource ', 'type ')):
            current = None
            match = re.match(r'resource 0x[0-9a-fA-F]+ (\S+)', line)
            if match and match[1] in wanted:
                current = match[1]
                if current in values:
                    raise ValueError()
                values[current] = []
        elif current and line.startswith('('):
            values[current].append(line)
    if values.keys() != wanted or any(len(v) != 1 for v in values.values()):
        raise ValueError()
    return {name: entries[0] for name, entries in values.items()}


def check_media(apk, resources):
    values = compiled_values(apk)
    with zipfile.ZipFile(apk) as z:
        if any(Path(n).name in {'google-services.json','budy_firebase.xml','Budy_Android_Assets.zip'} for n in z.namelist()):
            raise ValueError()
        for name, (relative, configs) in MEDIA.items():
            source = resources / relative
            match = re.fullmatch(r'\(([^)]*)\) \(file\) (res/[A-Za-z0-9_./-]+)', values[name])
            if not match or match[1] not in configs or '..' in match[2].split('/'):
                raise ValueError()
            entry, = [item for item in z.infolist() if item.filename == match[2]]
            if (Path(entry.filename).suffix != source.suffix or
                    entry.file_size != source.stat().st_size or
                    (source.suffix == '.wav' and entry.compress_type != zipfile.ZIP_STORED) or
                    z.read(entry) != source.read_bytes()):
                raise ValueError()
        fields = ET.parse(resources/'values/budy_firebase.xml').getroot()
        if len(fields) != 4 or {field.get('name') for field in fields} != STRINGS:
            raise ValueError()
        for field in fields:
            if not values['string/' + field.attrib['name']].startswith('() '):
                raise ValueError()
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
