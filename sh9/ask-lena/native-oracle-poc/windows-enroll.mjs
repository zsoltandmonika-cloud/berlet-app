// Run only on the owner's Windows PC. Explicit OAuth consent; no AI request.
// Creates a separate registration for the VM, not the existing Windows profile.
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFile, rm } from 'node:fs/promises';

const provider = 'sho-windows-dpapi-current-user-v1';
const ps = (script, input) => {
  const result = spawnSync('powershell.exe', ['-NoLogo','-NoProfile','-NonInteractive','-Command',script], {
    input, encoding:'utf8', windowsHide:true, maxBuffer: 4*1024*1024
  });
  if (result.error || result.status !== 0) throw Error('Windows secure operation failed');
  return result.stdout.trim();
};
const dpapi = {
  id: provider,
  isAvailable() { try { return this.decrypt(this.encrypt('SHO probe')) === 'SHO probe'; } catch { return false; } },
  encrypt(plaintext) {
    return Buffer.from(ps('Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $c=[System.Security.Cryptography.ProtectedData]::Protect($b,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Write([Convert]::ToBase64String($c))', Buffer.from(plaintext,'utf8').toString('base64')), 'base64');
  },
  decrypt(ciphertext) {
    return Buffer.from(ps('Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $c=[System.Security.Cryptography.ProtectedData]::Unprotect($b,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Write([Convert]::ToBase64String($c))',Buffer.from(ciphertext).toString('base64')), 'base64').toString('utf8');
  }
};
const remote = process.argv[2];
const key = process.argv[3];
const allowed = process.argv[4] === '--authorize';
const dir = 'sh9/ask-lena/native-oracle-poc';
const pin = 'a805942863586bf171d31634efd39c5d78f2d79a';
const blob = 'c3939350e8919508db6dda2c47378bdb53a4691c';
const service = 'sudo -n systemd-run --quiet --wait --pipe --collect --property=User=ubuntu --property=NoNewPrivileges=yes --property=LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key --setenv=HOME=/home/ubuntu /home/ubuntu/.local/node/bin/node ';
const vmDir = '/home/ubuntu/sho-native-oracle-poc/';
let phase = 'CONFIGURATION';
function ssh(command, input) {
  const r = spawnSync('ssh.exe',['-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-i',key,'ubuntu@'+remote,command], {
    input: input ?? Buffer.alloc(0), encoding:'utf8', windowsHide:true, maxBuffer:1024*1024, timeout:120000
  });
  if (r.error) throw Error('SSH operation failed');
  return r;
}
async function main() {
  if(process.platform !== 'win32' || !allowed || process.argv.length !== 5 || !/^\d{1,3}(\.\d{1,3}){3}$/.test(remote ?? '') || !key || !process.env.LOCALAPPDATA) throw Error('Explicit owner authorization and Windows required');
  if(!dpapi.isAvailable()) throw Error('DPAPI unavailable');
  phase = 'VM_PREFLIGHT';
  const base = 'https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/'+pin+'/'+dir+'/oracle-import.mjs';
  const setup = 'set -eu; umask 077; p=$(mktemp --suffix=.mjs); trap \'rm -f -- "$p"\' EXIT; curl -fsSL --proto "=https" --max-time 60 "'+base+'" -o "$p"; test "$(git hash-object "$p")" = "'+blob+'"; /home/ubuntu/.local/node/bin/node --check "$p"; t="'+vmDir+'oracle-import.mjs"; if test -e "$t" || test -L "$t"; then test -f "$t" && test ! -L "$t" && cmp -s "$p" "$t"; else install -m 600 "$p" "$t"; fi; rc=0; '+service+vmDir+'oracle-preflight.mjs || rc=$?; test "$rc" = 2';
  const pre = ssh(setup);
  if(pre.status !== 0 || !pre.stdout.includes('HOST_ID=READY SDK=READY ENCRYPTION=READY') || !pre.stdout.includes('SESSION=disconnected PLAN_SHARING=DISABLED')) throw Error('Destination not ready or already connected');
  console.log('VM_PREFLIGHT=PASS');
  phase = 'LOCAL_OAUTH';
  const sdk = join(homedir(),'sign-in-with-chatgpt-devkit','packages','local','dist');
  const {createChatGPT} = await import(pathToFileURL(join(sdk,'index.js')).href);
  const {ConnectionStore} = await import(pathToFileURL(join(sdk,'storage.js')).href);
  const storageDir = join(process.env.LOCALAPPDATA,'SHO','OracleEnrollment');
  const store = new ConnectionStore(storageDir,dpapi);
  const client = createChatGPT({
    appName:'SHO Native Bridge Local Test', appId:'sho-native-bridge-local-test',
    redirectPort:0, sendHostId:true, storageDir, credentialEncryption:dpapi,
    openBrowser(url) {
      const parsed = new URL(url);
      if(parsed.protocol !== 'https:' || parsed.hostname !== 'auth.openai.com') throw Error('Unexpected authorization origin');
      ps('$u=[Console]::In.ReadToEnd(); Start-Process $u',url);
    }
  });
  let session = await client.getSession();
  if(session.status !== 'connected' || !session.sharing) {
    console.log('Complete the OpenAI browser sign-in and approve plan sharing only for your own intended account.');
    session = await client.signIn({reconsent:true});
  }
  if(session.status !== 'connected' || !session.sharing) throw Error('Plan sharing not enabled');
  console.log('LOCAL_OAUTH=PASS PLAN_SHARING=ENABLED');
  phase = 'VM_IMPORT';
  const state = await store.withLock(async () => {
    const saved = await store.read();
    const p = saved?.profiles.find(x => x.id === saved.activeProfileId);
    if(!p || saved.profiles.length !== 1 || saved.pendingRegistrations.length || p.pendingRefresh || p.requiresNewRegistration || p.status !== 'connected' || !p.scopes?.includes('chatgpt.tokens.use.direct') || !p.credentials?.accessToken || !p.credentials?.refreshToken || !p.subject) throw Error('Unexpected registration state');
    return {version:2, activeProfileId:p.id, profiles:[p], pendingRegistrations:[]};
  });
  // Plaintext exists only in process memory and authenticated SSH transport.
  // Never print it, put it in command arguments, or create a plaintext file.
  const input = Buffer.from(JSON.stringify(state),'utf8');
  try {
    const r = ssh(service+vmDir+'oracle-import.mjs',input);
    if(r.status !== 0 || !r.stdout.split(/\r?\n/).includes('VM_CREDENTIAL_IMPORT=PASS')) throw Error('Import not verified; staging preserved');
  } finally { input.fill(0); }
  phase = 'LOCAL_CLEANUP';
  await writeFile(join(storageDir,'vm-transfer-complete'), 'VM owns this registration; do not refresh locally.\n', {flag:'wx'});
  await rm(join(storageDir,'chatgpt-auth.json'));
  console.log('VM_CREDENTIAL_IMPORT=PASS LOCAL_STAGING=REMOVED');
  phase = 'VM_VERIFY';
  const post = ssh(service+vmDir+'oracle-preflight.mjs');
  if(post.status !== 0 || !post.stdout.includes('SESSION=connected PLAN_SHARING=ENABLED')) throw Error('VM session not verified');
  console.log('VM_SESSION=CONNECTED PLAN_SHARING=ENABLED LIVE_TEST=NOT_RUN');
}
main().catch(() => { console.error('SHO_ENROLLMENT=HOLD PHASE='+phase); process.exitCode=1; });
