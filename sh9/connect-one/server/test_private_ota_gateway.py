from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
TEMPLATE = (HERE/'activate-direct-runtime.sh').read_text().split('cat > "$tmp/Caddyfile" <<EOF\n')[1].split('\nEOF')[0]
SOURCE = TEMPLATE.replace('$domain','sho-connect-one.duckdns.org').replace('$addr','127.0.0.1')+'\n'

class GatewayCandidate(unittest.TestCase):
    def generate(self, source, out):
        return subprocess.run([sys.executable,HERE/'prepare-private-ota-gateway.py',source,out],
                              capture_output=True,timeout=20).returncode

    def test_existing_paths_and_non_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            src,out=Path(d)/'source',Path(d)/'candidate'
            src.write_text(SOURCE)
            self.assertEqual(self.generate(src,out),0)
            snippet=(HERE/'private-ota.caddy').read_text()
            self.assertEqual(out.read_text().replace(snippet,''),SOURCE)
            self.assertEqual(src.read_text(),SOURCE)
            self.assertEqual(out.stat().st_mode & 0o777,0o600)
            self.assertNotEqual(self.generate(src,out),0)
            self.assertNotEqual(self.generate(out,Path(d)/'duplicate'),0)

    def test_unknown_layout_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            src,out=Path(d)/'source',Path(d)/'candidate'
            for source in [SOURCE.replace('8892','8891'),SOURCE.replace('404','200'),
                           SOURCE+'other.example {\n respond 404\n}\n',SOURCE.replace(' bind',' import foo\n bind')]:
                src.write_text(source)
                self.assertNotEqual(self.generate(src,out),0)
                self.assertFalse(out.exists())
