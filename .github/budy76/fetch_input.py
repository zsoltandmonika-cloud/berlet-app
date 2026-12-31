"""Receive the exact approved ZIP on a disposable runner without logging its URL."""
import base64
import hashlib
import io
import subprocess
import zipfile
import os
from pathlib import Path
import ssl
import sys
import urllib.parse
import urllib.request

LIMIT = 32 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def receive(url, target, digest, opener):
    parts = urllib.parse.urlsplit(url)
    if (parts.scheme != 'https' or not parts.hostname or parts.username is not None
            or parts.port not in (443, None) or parts.fragment or not parts.query):
        raise ValueError('signed HTTPS URL required')
    with opener.open(url, timeout=60) as stream:
        if stream.status != 200:
            raise ValueError('download rejected')
        data = stream.read(LIMIT+1)
    if len(data) > LIMIT or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('archive mismatch')
    with target.open('xb') as f:
        f.write(data)


# Alternate internal transfer: only the two approved small private members
# are carried in GitHub encrypted secrets, never committed to Git. The already
# published exact Build 75 artifact is fetched by the job's read-only token.
PRIVATE_SHA = 'd59349e1413c3488a02e516cd08ee989f9e068bf6e18f253c15a0012c31526fd'
BASE_SHA = '47e47f36a4717507022b48e23f771d2c608b523d5352be3d7e9d515e37844d78'
CANONICAL_SHA = '2c4c71d6cc108edcd4d0e769394b922dd76e57c3d54d617d29d02d8891d1e86e'
BASE_URL = 'https://api.github.com/repos/zsoltandmonika-cloud/berlet-app/actions/artifacts/18324727620/zip'


def canonical_archive(private, baseline):
    if (len(private) != 138479 or hashlib.sha256(private).hexdigest() != PRIVATE_SHA
            or len(baseline) != 13588879 or hashlib.sha256(baseline).hexdigest() != BASE_SHA):
        raise ValueError('approved input member mismatch')
    files = {'google-services.json': private[:1164],
             'Budy_Android_Assets.zip': private[1164:],
             'HH-One-Connect-One-Build75-SIGNED-NOT-LIVE.zip': baseline}
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_STORED) as z:
        for name in sorted(files):
            i = zipfile.ZipInfo(name, (1980,1,1,0,0,0))
            i.create_system = 3
            i.external_attr = 0o600 << 16
            i.compress_type = zipfile.ZIP_STORED
            z.writestr(i, files[name])
    data = out.getvalue()
    if hashlib.sha256(data).hexdigest() != CANONICAL_SHA:
        raise ValueError('canonical archive mismatch')
    return data


def receive_internal(target):
    parts = [os.environ.pop(f'BUDY76_INPUT_{i:02d}', '') for i in range(5)]
    if not all(parts):
        raise ValueError('missing protected input')
    private = b''.join(base64.b64decode(p.strip(), validate=True) for p in parts)
    if len(private) != 138479 or hashlib.sha256(private).hexdigest() != PRIVATE_SHA:
        raise ValueError('private input mismatch')
    path = target.with_name('baseline75-input.zip')
    data = canonical_archive(private, path.read_bytes())
    with target.open('xb') as f:
        f.write(data)


def fetch_baseline(path):
    # curl strips Authorization on cross-host redirects unless explicitly trusted.
    # Supply the token through stdin config, not argv, and suppress URL/error output.
    token = os.environ.pop('GH_TOKEN')
    if not token or any(x in token for x in ('\n','\r','"','\\')):
        raise ValueError('invalid runner token')
    config = ('header = "Authorization: Bearer ' + token + '"\n'
              'header = "Accept: application/vnd.github+json"\n')
    if path.exists():
        raise ValueError('unexpected baseline file')
    try:
        subprocess.run(['curl','--disable','--config','-','--fail','--silent','--location',
                        '--proto','=https','--proto-redir','=https',
                        '--max-time','90','--max-filesize','16777216',
                        '--output',str(path),BASE_URL],
                       input=config.encode(), stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True)
        if path.stat().st_size != 13588879 or hashlib.sha256(path.read_bytes()).hexdigest() != BASE_SHA:
            raise ValueError('invalid baseline')
    except Exception:
        path.unlink(missing_ok=True)
        raise


if __name__ == '__main__':
    os.umask(0o077)
    try:
        opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
        target = Path(os.environ['RUNNER_TEMP'])/'input76.zip'
        if sys.argv[1:] == ['--baseline']:
            fetch_baseline(target.with_name('baseline75-input.zip'))
            sys.exit(0)
        url = os.environ.pop('BUDY76_INPUT_URL', '')
        if url:
            receive(url, target, Path(__file__).with_name('approved-archive.sha256').read_text().strip(), opener)
        else:
            if not all(os.environ.get(f'BUDY76_INPUT_{i:02d}') for i in range(5)):
                sys.exit('::error::Incomplete protected input. Five BUDY76_INPUT chunks are required.')
            receive_internal(target)
    except Exception:
        sys.exit('::error::Private input unavailable or integrity check failed. Signing stopped.')
