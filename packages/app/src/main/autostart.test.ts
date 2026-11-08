import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { setAutostart } from './autostart';

describe('autostart', () => {
  it('creates desktop file when enabled', () => {
    const home = mkdtempSync(join(tmpdir(), 'home-'));
    setAutostart(home, true);
    expect(existsSync(join(home, '.config', 'autostart', 'roadmap-mentor.desktop'))).toBe(true);
    rmSync(home, { recursive: true, force: true });
  });
  it('removes when disabled', () => {
    const home = mkdtempSync(join(tmpdir(), 'home-'));
    setAutostart(home, true);
    setAutostart(home, false);
    expect(existsSync(join(home, '.config', 'autostart', 'roadmap-mentor.desktop'))).toBe(false);
    rmSync(home, { recursive: true, force: true });
  });
});
