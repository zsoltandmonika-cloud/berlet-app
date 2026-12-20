// Isolated VM PoC. No credential export, OAuth, public listener or automatic AI call.
import { readFile, mkdir, open, lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createCredentialEncryption } from './credential-encryption.mjs';

const home = homedir();
const storageDir = join(home, '.config', 'sho-runtime', 'siwc');
const sdkFile = join(home, 'sign-in-with-chatgpt-devkit', 'packages', 'local', 'dist', 'index.js');
const hostSource = join(home, '.config', 'sho-runtime', 'host-id');
const hostFile = join(storageDir, 'chatgpt-host.json');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
async function ensureHost() {
  const raw = (await readFile(hostSource, 'utf8')).trim();
  if (!uuid.test(raw)) throw new Error('Invalid VM host identifier');
  const expected = 'urn:uuid:' + raw;
  await mkdir(storageDir, { recursive: true, mode: 0o700 });
  const dir = await lstat(storageDir);
  if (!dir.isDirectory() || dir.isSymbolicLink() || (dir.mode & 0o077) || dir.uid !== process.getuid()) {
    throw new Error('Unsafe storage directory');
  }
  try {
    const file = await open(hostFile, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify({version: 1, id: expected})); await file.sync(); }
    finally { await file.close(); }
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const info = await lstat(hostFile);
    if (!info.isFile() || (info.mode & 0o077) || info.uid !== process.getuid()) throw new Error('Unsafe host file');
    const saved = JSON.parse(await readFile(hostFile, 'utf8'));
    if (saved.version !== 1 || saved.id !== expected) throw new Error('Host ID mismatch; existing file preserved');
  }
}

async function main() {
  if (process.platform !== 'linux' || !process.getuid || process.getuid() === 0) throw new Error('Run as dedicated non-root Linux user');
  if (process.argv.length > 3 || (process.argv[2] && process.argv[2] !== '--live')) throw new Error('Unsupported argument');
  await ensureHost();
  const { createChatGPT } = await import(sdkFile);
  if (typeof createChatGPT !== 'function') throw new Error('SIWC SDK export unavailable');
  const credentialEncryption = createCredentialEncryption();
  if (!(await credentialEncryption.isAvailable())) {
    console.log('HOST_ID=READY SDK=READY ENCRYPTION=HOLD');
    process.exitCode = 2;
    return;
  }
  const client = createChatGPT({
    appName: 'SHO Native Bridge Local Test',
    appId: 'sho-native-bridge-local-test',
    redirectPort: 0, sendHostId: true, storageDir, credentialEncryption
  });
  const session = await client.getSession();
  console.log('HOST_ID=READY SDK=READY ENCRYPTION=READY');
  console.log('SESSION=' + session.status + ' PLAN_SHARING=' + (session.sharing ? 'ENABLED' : 'DISABLED'));
  if (session.status !== 'connected' || !session.sharing) { process.exitCode = 2; return; }
  if (process.argv[2] !== '--live') return;
  const start = performance.now();
  const models = await client.listModels({signal: AbortSignal.timeout(60000)});
  if (!models.length) throw new Error('No eligible model');
  const preferred = models.find(m => m.slug === 'gpt-6.2' || m.slug === 'gpt-6-2') ?? models[0];
  const result = await client.streamResponse({
    model: preferred.slug, input: 'Reply with exactly SHO_NATIVE_OK and no other text.',
    signal: AbortSignal.timeout(90000)
  });
  if (result.text.trim() !== 'SHO_NATIVE_OK') throw new Error('Unexpected smoke-test result');
  console.log('LIVE_RESPONSE=PASS ELAPSED_MS=' + Math.round(performance.now()-start));
}
main().catch(error => {
  // Avoid raw SDK errors, account identity and credentials in logs.
  console.error('PREFLIGHT=HOLD CODE=' + (typeof error?.code === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(error.code) ? error.code : 'CHECK_CONFIGURATION'));
  process.exitCode = 1;
});
