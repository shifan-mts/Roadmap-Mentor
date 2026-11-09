import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  getSelectedStorageBackend?(): string;
  encryptString(value: string): Buffer;
  decryptString(value: Buffer): string;
}

export class FileSecretStore {
  private readonly file: string;
  constructor(
    private readonly safe: SafeStorageLike,
    dataDir: string,
  ) {
    this.file = join(dataDir, 'secrets.json');
  }

  available(): boolean {
    if (!this.safe.isEncryptionAvailable()) return false;
    const backend = this.safe.getSelectedStorageBackend?.();
    if (backend === 'basic_text') return false;
    return true;
  }

  private readMap(): Record<string, string> {
    if (!existsSync(this.file)) return {};
    try {
      return JSON.parse(readFileSync(this.file, 'utf8')) as Record<string, string>;
    } catch {
      return {};
    }
  }

  private writeMap(map: Record<string, string>): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(map), 'utf8');
  }

  async get(name: string): Promise<string | null> {
    const map = this.readMap();
    const enc = map[name];
    if (!enc) return null;
    return this.safe.decryptString(Buffer.from(enc, 'base64'));
  }

  async set(name: string, value: string): Promise<void> {
    if (!this.available()) throw new Error('secret store unavailable');
    const map = this.readMap();
    map[name] = this.safe.encryptString(value).toString('base64');
    this.writeMap(map);
  }

  async delete(name: string): Promise<void> {
    const map = this.readMap();
    delete map[name];
    this.writeMap(map);
  }
}
