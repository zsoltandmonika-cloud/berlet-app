"""Synthetic APK resource table tests. No release input or signing material."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import wave
import zipfile

from PIL import Image

from check_release import check_media, compiled_values, STRINGS


class CompiledResources(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name)
        cls.res = cls.root / 'res'
        for folder in ('raw', 'drawable-nodpi', 'values'):
            (cls.res / folder).mkdir(parents=True)
        cls.sound = cls.res / 'raw/budy_mail_chime_loud.wav'
        with wave.open(str(cls.sound), 'wb') as sound:
            sound.setparams((1, 2, 16000, 0, 'NONE', ''))
            sound.writeframes(bytes(320))
        Image.new('RGB', (4, 4), 'blue').save(cls.res / 'drawable-nodpi/budy_postman.webp')
        (cls.res / 'values/budy_firebase.xml').write_text(
            '<resources>' + ''.join(f'<string name="{k}">fixture_{k}</string>'
                                   for k in sorted(STRINGS)) + '</resources>')
        manifest = cls.root / 'AndroidManifest.xml'
        manifest.write_text('<manifest package="hu.zsoltmonika.healthhubbridge"/>')
        sdk = Path(os.environ['ANDROID_HOME'])
        aapt = sdk / 'build-tools/35.0.0/aapt2'
        analyzer = next((sdk / 'cmdline-tools').glob('*/bin/apkanalyzer'))
        path = os.pathsep.join([str(aapt.parent), str(analyzer.parent), os.environ['PATH']])
        cls.enterClassContext(patch.dict(os.environ, PATH=path))
        cls.linked = cls.root / 'linked.ap_'
        cls.optimized = cls.root / 'optimized.ap_'
        compiled = cls.root / 'flat.zip'
        subprocess.run([aapt, 'compile', '--dir', cls.res, '-o', compiled], check=True)
        subprocess.run([aapt, 'link', '--manifest', manifest, '-I',
                        sdk / 'platforms/android-36/android.jar', '-o', cls.linked, compiled], check=True)
        subprocess.run([aapt, 'optimize', '--shorten-resource-paths', '-o', cls.optimized,
                        cls.linked], check=True)

    def test_normal_and_shortened_paths(self):
        with zipfile.ZipFile(self.optimized) as archive:
            self.assertFalse(any(n.endswith(self.sound.name) for n in archive.namelist()))
        for apk in (self.linked, self.optimized):
            check_media(apk, self.res)

    def test_reject_decoy_or_compressed_sound(self):
        entry = compiled_values(self.optimized)['raw/budy_mail_chime_loud'].split()[-1]
        bad = self.root / 'bad.ap_'
        for tamper in (True, False):
            with zipfile.ZipFile(self.optimized) as src, zipfile.ZipFile(bad, 'w') as dst:
                for item in src.infolist():
                    data = src.read(item)
                    if item.filename == entry:
                        if tamper:
                            data = data[:-1] + b'X'
                        else:
                            item.compress_type = zipfile.ZIP_DEFLATED
                    dst.writestr(item, data)
                dst.writestr('res/raw/' + self.sound.name, self.sound.read_bytes())
            with self.assertRaises(ValueError):
                check_media(bad, self.res)

    def test_reject_alternate_or_missing_config(self):
        dump = subprocess.check_output(['aapt2', 'dump', 'resources', self.optimized], text=True)
        sound = compiled_values(self.optimized)['raw/budy_mail_chime_loud']
        for alternate in ('', sound + '\n      ' + sound.replace('()', '(fr)')):
            with patch('check_release.subprocess.check_output', return_value=dump.replace(sound, alternate)):
                with self.assertRaises(ValueError):
                    compiled_values(self.optimized)
