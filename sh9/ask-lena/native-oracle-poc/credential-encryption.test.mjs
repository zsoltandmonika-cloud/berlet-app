import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCredentialEncryption } from './credential-encryption.mjs';

test('isolated credential adapter: fail closed, round-trip, tamper, wrong key', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sho-siwc-test-'));
  const path = join(dir, 'sho-siwc-key');
  const adapter = createCredentialEncryption(dir);
  try {
    assert.equal(await adapter.isAvailable(), false);
    await assert.rejects(adapter.encrypt('synthetic'));
    await writeFile(path, Buffer.alloc(4), {mode: 0o600});
    assert.equal(await adapter.isAvailable(), false);
    await writeFile(path, randomBytes(32));
    assert.equal(await adapter.isAvailable(), true);
    const sample = 'synthetic-only: árvíztűrő tükörfúrógép';
    const a = await adapter.encrypt(sample);
    const b = await adapter.encrypt(sample);
    assert.notDeepEqual(a, b);
    assert.equal(a.includes(Buffer.from(sample)), false);
    assert.equal(await adapter.decrypt(a), sample);
    const tampered = Buffer.from(a); tampered[tampered.length - 1] ^= 1;
    await assert.rejects(adapter.decrypt(tampered));
    await assert.rejects(adapter.decrypt(Buffer.alloc(10)));
    await writeFile(path, randomBytes(32));
    await assert.rejects(adapter.decrypt(a));
  } finally { await rm(dir, {recursive: true, force: true}); }
});
