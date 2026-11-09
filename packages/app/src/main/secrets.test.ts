import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FileSecretStore, type SafeStorageLike } from './secrets';

function makeFake(available: boolean, backend?: string): SafeStorageLike {
  return {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend ?? (available ? 'gnome_libsecret' : 'basic_text'),
    encryptString: (v) => Buffer.from(`enc:${v}`, 'utf8'),
    decryptString: (b) => b.toString('utf8').replace(/^enc:/, ''),
  };
}

describe('FileSecretStore', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ss-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('available true for strong backend', () => {
    const s = new FileSecretStore(makeFake(true, 'gnome_libsecret'), dir);
    expect(s.available()).toBe(true);
  });
  it('available false when encryption unavailable', () => {
    const s = new FileSecretStore(makeFake(false), dir);
    expect(s.available()).toBe(false);
  });
  it('available false for basic_text backend', () => {
    const s = new FileSecretStore(makeFake(true, 'basic_text'), dir);
    expect(s.available()).toBe(false);
  });
  it('round trips when available', async () => {
    const s = new FileSecretStore(makeFake(true, 'gnome_libsecret'), dir);
    await s.set('key', 'secret');
    expect(await s.get('key')).toBe('secret');
  });
  it('set refuses when unavailable', async () => {
    const s = new FileSecretStore(makeFake(false), dir);
    await expect(s.set('key', 'v')).rejects.toThrow();
  });
  it('delete removes value', async () => {
    const s = new FileSecretStore(makeFake(true, 'gnome_libsecret'), dir);
    await s.set('key', 'secret');
    await s.delete('key');
    expect(await s.get('key')).toBeNull();
  });
});
