import hashlib
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock
from fetch_input import receive, NoRedirect


class Input(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.out = Path(temp.name)/'input.zip'
        self.digest = hashlib.sha256(b'fixture').hexdigest()
        self.url = 'https://storage.invalid/test?signature=fixture'
        self.opener = Mock()
        self.opener.open.return_value = io.BytesIO(b'fixture')
        self.opener.open.return_value.status = 200

    def test_exact(self):
        receive(self.url,self.out,self.digest,self.opener)
        self.assertEqual(self.out.read_bytes(),b'fixture')

    def test_mismatch(self):
        with self.assertRaises(ValueError):
            receive(self.url,self.out,'0'*64,self.opener)
        self.assertFalse(self.out.exists())

    def test_reject_insecure(self):
        for url in ['http://storage.invalid/test?q=x','https://storage.invalid/test',
                    'https://x@storage.invalid/t?q=1','https://storage.invalid:444/t?q=x']:
            with self.assertRaises(ValueError):
                receive(url,self.out,self.digest,self.opener)
        self.opener.open.assert_not_called()
        self.assertIsNone(NoRedirect().redirect_request())


if __name__ == '__main__':
    unittest.main()
