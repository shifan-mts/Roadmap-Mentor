import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Clock } from '@rm/contracts';
import { afterEach, describe, expect, it } from 'vitest';

import { openDatabase } from './db';
import { createCore } from './index';

const FIXTURE = readFileSync(join(process.cwd(), '../../fixtures/roadmaps/valid-small.md'), 'utf8');
const temps: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'rm-core-integration-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('createCore', () => {
  it('runs the full import -> track -> report -> export -> backup flow', () => {
    const clock: Clock = {
      now: () => new Date('2026-11-09T08:00:00.000Z'),
      today: () => '2026-11-09',
    };
    const core = createCore({ dbPath: ':memory:', clock });
    const dir = tempDir();

    const parsed = core.parser.parse(FIXTURE);
    expect(parsed.issues).toEqual([]);
    expect(parsed.roadmap?.meta.id).toBe('small-roadmap');

    const imported = core.roadmaps.import(FIXTURE);
    expect(imported.ok).toBe(true);

    expect(core.tasks.setStatus('small-roadmap', 'D01-T01', 'done').ok).toBe(true);
    expect(core.tasks.setStatus('small-roadmap', 'D01-T02', 'skipped').ok).toBe(true);
    expect(
      core.journal.save('small-roadmap', {
        taskKey: 'D01-T01',
        howDone: 'installed the toolchain',
        actualMin: 35,
      }).ok,
    ).toBe(true);

    const report = core.reports.build('small-roadmap', '2026-11-09');
    if (!report.ok) throw new Error(report.error.message);
    expect(report.data.done).toHaveLength(1);
    expect(report.data.skipped).toHaveLength(1);

    const markdown = core.reports.render(report.data, 'markdown');
    expect(markdown).toContain('D01-T01 Install the toolchain');

    const exported = core.reports.exportToFile('small-roadmap', '2026-11-09', 'markdown', dir);
    if (!exported.ok) throw new Error(exported.error.message);
    expect(readFileSync(exported.data.path, 'utf8')).toBe(markdown);

    const all = core.reports.exportAll('small-roadmap', join(dir, 'bundle'));
    expect(all.ok && all.data.files).toBe(4);

    const backupPath = join(dir, 'backup.db');
    const backup = core.reports.backup(backupPath);
    expect(backup.ok).toBe(true);

    const copy = openDatabase(backupPath, { now: () => new Date('2026-11-09T08:00:00.000Z') });
    const state = copy
      .prepare("SELECT status FROM task_state WHERE task_key = 'D01-T01'")
      .get() as { status: string };
    expect(state.status).toBe('done');
    copy.close();

    expect(core.progress.overview('small-roadmap').ok).toBe(true);
    expect(core.repos.reports.get('small-roadmap', '2026-11-09')).not.toBeNull();
    expect(core.repos.settings.get().provider).toBe('ollama');

    core.close();
  });
});
