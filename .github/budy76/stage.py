"""Private release job only. Input directory must be outside the checkout."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from media import media

BASE_ARCHIVE = '47e47f36a4717507022b48e23f771d2c608b523d5352be3d7e9d515e37844d78'
PACKAGE = 'hu.zsoltmonika.healthhubbridge'


def require(value):
    if not value:
        raise ValueError('invalid private release input')


def client_xml(config, project_id):
    require('private_key' not in config and config.get('type') != 'service_account')
    info = config['project_info']
    require(info['project_id'] == project_id and re.fullmatch('[a-z][a-z0-9-]{4,29}', project_id))
    sender = info['project_number']
    require(re.fullmatch('[0-9]{5,20}', sender))
    client, = [c for c in config['client'] if
               c['client_info'].get('android_client_info', {}).get('package_name') == PACKAGE]
    appid = client['client_info']['mobilesdk_app_id']
    require(re.fullmatch('1:'+sender+':android:[a-f0-9]{12,64}', appid))
    key, = client['api_key']
    require(re.fullmatch('AIza[A-Za-z0-9_-]{35}', key['current_key']))
    root = ET.Element('resources')
    for name, value in {'google_app_id': appid, 'google_api_key': key['current_key'],
                        'project_id': project_id, 'gcm_defaultSenderId': sender}.items():
        ET.SubElement(root, 'string', name=name, translatable='false').text = value
    return ET.tostring(root, encoding='utf-8', xml_declaration=True)


def stage(source, dest):
    require(not source.is_relative_to(Path.cwd()) and not dest.exists())
    archive = source/'build75.zip'
    require(hashlib.sha256(archive.read_bytes()).hexdigest() == BASE_ARCHIVE)
    with zipfile.ZipFile(archive) as z:
        apk = z.read('HealthHub-Connect-v0.15.48-ota.apk')
        require(z.read('SHA256SUMS').decode().split() ==
                [hashlib.sha256(apk).hexdigest(), 'HealthHub-Connect-v0.15.48-ota.apk'])
    xml = client_xml(json.loads((source/'google-services.json').read_text()), os.environ['BUDY_PROJECT_ID'])
    pending = {'values/budy_firebase.xml': xml}
    for path, key in [('drawable-nodpi/budy_postman.webp', 'BUDY_WEBP_SHA256'),
                      ('raw/budy_mail_chime_loud.wav', 'BUDY_WAV_SHA256')]:
        data = media(source, Path(path).name)
        require(data[:4] == b'RIFF' and data[8:12] == (b'WEBP' if path.endswith('webp') else b'WAVE'))
        require(hashlib.sha256(data).hexdigest() == os.environ[key])
        pending[path] = data
    with (Path(os.environ['RUNNER_TEMP'])/'baseline75.apk').open('xb') as f:
        f.write(apk)
    dest.mkdir()
    for path, data in pending.items():
        target = dest/'res'/path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


if __name__ == '__main__':
    os.umask(0o077)
    try:
        stage(Path(os.environ['BUDY_INPUT']).resolve(), Path('healthhub/android-bridge/app/src/budyFirebasePrivate'))
    except Exception:
        sys.exit('STOP: private Build 75 archive, Firebase client, media or integrity pins missing or invalid.')
