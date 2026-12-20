// Owner-initiated SIWC self-hosted VM migration. Input only via authenticated SSH.
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createCredentialEncryption } from './credential-encryption.mjs';

async function main() {
  if (process.platform !== 'linux' || !process.getuid || process.getuid() === 0 || process.stdin.isTTY) throw Error('Invalid runtime');
  const home = homedir();
  const storageDir = join(home, '.config/sho-runtime/siwc');
  const expected = 'urn:uuid:' + (await readFile(join(home, '.config/sho-runtime/host-id'), 'utf8')).trim();
  const host = JSON.parse(await readFile(join(storageDir, 'chatgpt-host.json'), 'utf8'));
  if (host.version !== 1 || host.id !== expected || !/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(expected)) throw Error('Host identity mismatch');
  const encryption = createCredentialEncryption();
  if (!await encryption.isAvailable()) throw Error('Encryption unavailable');
  const { ConnectionStore } = await import(join(home, 'sign-in-with-chatgpt-devkit/packages/local/dist/storage.js'));
  const store = new ConnectionStore(storageDir, encryption);
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > 512 * 1024) throw Error('Input too large');
      chunks.push(chunk);
    }
    const input = Buffer.concat(chunks);
    let state;
    try { state = JSON.parse(input.toString('utf8')); } finally { input.fill(0); }
    if (state.version !== 2 || state.profiles?.length !== 1 || state.pendingRegistrations?.length !== 0) throw Error('Invalid migration state');
    const p = state.profiles[0];
    if (state.activeProfileId !== p.id || p.status !== 'connected' || !p.scopes?.includes('chatgpt.tokens.use.direct') || !p.credentials?.accessToken || !p.credentials?.refreshToken || !p.subject || p.pendingRefresh || p.requiresNewRegistration) throw Error('Invalid registration');
    await store.withLock(async () => {
      const existing = await store.read();
      if (existing?.profiles?.length || existing?.pendingRegistrations?.length) throw Error('Destination already has registration; existing state preserved');
      await store.write(state);
      const saved = await store.read();
      if (saved?.activeProfileId !== state.activeProfileId || saved?.profiles?.[0]?.clientId !== p.clientId) throw Error('Verification failed');
    });
    console.log('VM_CREDENTIAL_IMPORT=PASS');
  } finally { for (const chunk of chunks) chunk.fill(0); }
}
main().catch(() => { console.error('VM_CREDENTIAL_IMPORT=HOLD'); process.exitCode = 1; });
