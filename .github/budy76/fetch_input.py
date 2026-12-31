"""Receive the exact approved ZIP on a disposable runner without logging its URL."""
import hashlib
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


if __name__ == '__main__':
    os.umask(0o077)
    try:
        opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
        receive(os.environ.pop('BUDY76_INPUT_URL'), Path(os.environ['RUNNER_TEMP'])/'input76.zip',
                Path(__file__).with_name('approved-archive.sha256').read_text().strip(), opener)
    except Exception:
        sys.exit('::error::Private input unavailable or integrity check failed. Signing stopped.')
