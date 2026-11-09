import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function setAutostart(homeDir: string, enabled: boolean): void {
  const dir = join(homeDir, '.config', 'autostart');
  const file = join(dir, 'roadmap-mentor.desktop');
  if (!enabled) {
    try {
      rmSync(file);
    } catch {
      /* ignore */
    }
    return;
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    file,
    '[Desktop Entry]\nType=Application\nName=Roadmap Mentor\nExec=roadmap-mentor\n',
    'utf8',
  );
}
