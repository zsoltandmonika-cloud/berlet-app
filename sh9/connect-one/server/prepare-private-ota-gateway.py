"""Generate an offline candidate from a reviewed Caddyfile. Never install or reload."""
import argparse
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile

def render(source, snippet):
    if 'private-ota' in source or '@sho_private_ota' in source:
        raise ValueError('existing OTA configuration')
    # Only the single-site layout used by activate-direct-runtime.sh.
    match = re.findall(r'(?m)^sho-connect-one\.duckdns\.org \{[ \t]*$', source)
    if len(match) != 1 or re.search(r'(?m)^\s*import\s', source):
        raise ValueError('unrecognized gateway')
    prefix, site = source.split(match[0], 1)
    if len(re.findall(r'(?m)^}\s*$',source)) != 2 or not re.fullmatch(r'(?s)\s*\{.*?\}\s*', prefix) or not re.fullmatch(
            r'(?s).*?\n[ \t]+handle \{\s+respond 404\s+\}\s*\}\s*', site):
        raise ValueError('unexpected fallback')
    if not re.search(r'(?m)^\s*handle @connect_one \{\s*reverse_proxy 127\.0\.0\.1:8892\s*\}', site):
        raise ValueError('unrecognized upstream')
    marker = re.findall(r'(?m)^[ \t]+handle \{[ \t]*$', site)
    if len(marker) != 1:
        raise ValueError('ambiguous fallback')
    before, after = source.rsplit('\n'+marker[0], 1)
    return before+'\n'+snippet.rstrip()+'\n'+marker[0]+after

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        parent = args.output.parent.stat()
        if parent.st_uid != os.getuid() or stat.S_IMODE(parent.st_mode) != 0o700:
            raise ValueError('private output directory required')
        text = render(args.source.read_text(),Path(__file__).with_name('private-ota.caddy').read_text())
        with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp:
            candidate = Path(tmp)/'Caddyfile'
            candidate.write_text(text)
            subprocess.run(['caddy','adapt','--config',str(candidate),'--adapter','caddyfile'],
                           check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15)
            os.link(candidate,args.output)
    except (ValueError,OSError,subprocess.SubprocessError) as error:
        raise SystemExit('CANDIDATE_REJECTED '+type(error).__name__)
    print('CANDIDATE_ADAPTED=PASS LIVE_CONFIG_UNCHANGED=YES')
