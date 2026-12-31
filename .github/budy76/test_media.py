import io
import tempfile
import unittest
import wave
import zipfile
from pathlib import Path
from media import media


class MediaTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.name = 'budy_mail_chime_loud.wav'
        self.archive = self.root/'Budy_Android_Assets.zip'
        data = io.BytesIO()
        with wave.open(data, 'wb') as sound:
            sound.setparams((1,2,16000,0,'NONE',''))
            sound.writeframes(bytes(320))
        self.data = data.getvalue()

    def test_scoped_read(self):
        with zipfile.ZipFile(self.archive,'w') as archive:
            archive.writestr('res/raw/'+self.name,self.data)
            archive.writestr('../forbidden',b'ignore')
        self.assertEqual(media(self.root,self.name),self.data)
        self.assertEqual(list(self.root.iterdir()),[self.archive])

    def test_duplicates(self):
        with zipfile.ZipFile(self.archive,'w') as archive:
            for folder in ('a/', 'b/'):
                archive.writestr(folder+self.name,self.data)
        with self.assertRaises(ValueError):
            media(self.root,self.name)

    def test_truncated_audio(self):
        (self.root/self.name).write_bytes(self.data[:-8])
        with self.assertRaises(ValueError):
            media(self.root,self.name)

    def test_bad_image(self):
        (self.root/'budy_postman.webp').write_bytes(b'RIFF0000WEBP')
        with self.assertRaises(OSError):
            media(self.root,'budy_postman.webp')


if __name__ == '__main__':
    unittest.main()
