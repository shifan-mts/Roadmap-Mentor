import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, '..');
const source = join(appDir, '..', 'ui', 'dist');
const target = join(appDir, 'dist', 'renderer');

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
].join('; ');

await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true });
await cp(
  join(appDir, '..', 'core', 'src', 'db', 'migrations'),
  join(appDir, 'dist', 'main', 'migrations'),
  {
    recursive: true,
  },
);

const htmlPath = join(target, 'index.html');
const html = await readFile(htmlPath, 'utf8');
const tag = `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`;
await writeFile(htmlPath, html.replace('<head>', `<head>\n    ${tag}`));

process.stdout.write('[roadmap-mentor] renderer copied\n');
