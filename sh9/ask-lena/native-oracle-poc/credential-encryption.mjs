// SHO Native Gateway isolated PoC: OS-protected runtime key, encrypted SDK state.
// Provision a random 32-byte key with systemd-creds, then use
// LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key
// in a dedicated unprivileged service. Never put keys or tokens in git or env.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ID = 'sho-systemd-aes256gcm-v1';
const MAGIC = Buffer.from('SHO1');
const AAD = Buffer.from(ID);
const NAME = 'sho-siwc-key';

export function createCredentialEncryption(directory = process.env.CREDENTIALS_DIRECTORY) {
  async function loadKey() {
    if (!directory) throw new Error('systemd credential directory unavailable');
    const key = await readFile(join(directory, NAME));
    if (key.length !== 32) { key.fill(0); throw new Error('Invalid runtime key length'); }
    return key;
  }
  return {
    id: ID,
    async isAvailable() {
      try { const key = await loadKey(); key.fill(0); return true; }
      catch { return false; }
    },
    async encrypt(plaintext) {
      const key = await loadKey();
      try {
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', key, iv);
        cipher.setAAD(AAD);
        const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
        return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
      } finally { key.fill(0); }
    },
    async decrypt(ciphertext) {
      const bytes = Buffer.from(ciphertext);
      if (bytes.length < 32 || !bytes.subarray(0, 4).equals(MAGIC)) throw new Error('Invalid credential envelope');
      const key = await loadKey();
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(4, 16));
        decipher.setAAD(AAD);
        decipher.setAuthTag(bytes.subarray(16, 32));
        return Buffer.concat([decipher.update(bytes.subarray(32)), decipher.final()]).toString('utf8');
      } finally { key.fill(0); }
    },
  };
}
