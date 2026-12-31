"""Private runner. Check the reviewed outer archive before parsing any member."""
import hashlib
import json
import os
from pathlib import Path
import sys
import zipfile
from stage import BASE_ARCHIVE, client_xml, require
from media import media

FILES = {'HH-One-Connect-One-Build75-SIGNED-NOT-LIVE.zip':'build75.zip',
         'Budy_Android_Assets.zip':'Budy_Android_Assets.zip',
         'google-services.json':'google-services.json'}


def prepare(archive, target, digest):
    require(not target.resolve().is_relative_to(Path.cwd()))
    require(archive.stat().st_size <= 32*1024*1024)
    require(hashlib.sha256(archive.read_bytes()).hexdigest() == digest)
    with zipfile.ZipFile(archive) as z:
        require(sorted(z.namelist()) == sorted(FILES))
        require(sum(x.file_size for x in z.infolist()) < 50*1024*1024)
        contents = {dst:z.read(src) for src,dst in FILES.items()}
    require(hashlib.sha256(contents['build75.zip']).hexdigest() == BASE_ARCHIVE)
    cfg = json.loads(contents['google-services.json'])
    project = cfg['project_info']['project_id']
    client_xml(cfg, project)
    target.mkdir(mode=0o700)
    for name, data in contents.items():
        (target/name).write_bytes(data)
    values = {'BUDY_INPUT':str(target.resolve()), 'BUDY_PROJECT_ID':project}
    for name,key in [('budy_postman.webp','BUDY_WEBP_SHA256'),('budy_mail_chime_loud.wav','BUDY_WAV_SHA256')]:
        values[key] = hashlib.sha256(media(target,name)).hexdigest()
    return values


if __name__ == '__main__':
    os.umask(0o077)
    try:
        values = prepare(Path(os.environ['BUDY_ARCHIVE']), Path(os.environ['RUNNER_TEMP'])/'budy-input',
                         os.environ['BUDY_ARCHIVE_SHA256'])
        os.environ.update(values)
        from stage import stage
        stage(Path(values['BUDY_INPUT']), Path('healthhub/android-bridge/app/src/budyFirebasePrivate'))
    except Exception:
        sys.exit('STOP: private input missing, changed or invalid')
