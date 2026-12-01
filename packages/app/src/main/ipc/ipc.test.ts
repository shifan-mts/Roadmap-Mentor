import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCore } from '@rm/core';
import type { SecretStore, ProviderRegistry, MentorService } from '@rm/contracts';
import { RealClock } from '../composition';
import type { Dialogs } from '../dialogs';
import { makeRoadmapHandlers } from './roadmap';
import { makeTaskHandlers } from './tasks';
import { makeProgressHandlers } from './progress';
import { makeReportHandlers } from './reports';
import { makeSettingsHandlers } from './settings';
import { makeMentorHandlers } from './mentor';

const FIXTURE = readFileSync(
  join(process.cwd(), '..', '..', 'fixtures', 'roadmaps', 'valid-small.md'),
  'utf8',
);

// Reports cannot be built for past dates, so use the real current day.
const TODAY = new Date().toISOString().slice(0, 10);

describe('ipc handlers', () => {
  let dir: string;
  let core: ReturnType<typeof createCore>;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ipc-'));
    core = createCore({ dbPath: join(dir, 'app.db'), clock: new RealClock() });
  });

  afterEach(() => {
    core.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('imports a fixture roadmap', async () => {
    const roadmap = makeRoadmapHandlers(core);
    const result = await roadmap.validate(FIXTURE);
    expect(result.ok).toBe(true);
    const imported = await roadmap.import(FIXTURE);
    expect(imported.ok).toBe(true);
  });

  it('today returns a result for a roadmap', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);
    const tasks = makeTaskHandlers(core);
    const today = await tasks.today('small-roadmap');
    expect(today.ok).toBe(true);
  });

  it('shiftSchedule stores a shift that shifts returns', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);

    const shifted = await roadmap.shiftSchedule('small-roadmap', 2, 3);
    expect(shifted.ok).toBe(true);

    const listed = await roadmap.shifts('small-roadmap');
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.data).toEqual([{ fromDay: 2, days: 3, createdAt: expect.any(String) }]);
    }
  });

  it('clearShifts removes recorded shifts', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);

    expect((await roadmap.shiftSchedule('small-roadmap', 2, 3)).ok).toBe(true);
    expect((await roadmap.clearShifts('small-roadmap')).ok).toBe(true);

    const listed = await roadmap.shifts('small-roadmap');
    expect(listed.ok).toBe(true);
    if (listed.ok) expect(listed.data).toEqual([]);

    const invalid = await roadmap.clearShifts('');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error.code).toBe('VALIDATION');
  });

  it('setStatus flips a task and invalid input returns VALIDATION', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);
    const tasks = makeTaskHandlers(core);
    const set = await tasks.setStatus('small-roadmap', 'D01-T01', 'done');
    expect(set.ok).toBe(true);

    const invalid = await tasks.setStatus('', '', 'nope');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error.code).toBe('VALIDATION');
  });

  it('progress.overview returns a result', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);
    const progress = makeProgressHandlers(core);
    const overview = await progress.overview('small-roadmap');
    expect(overview.ok).toBe(true);
  });

  it('reports.build returns a result', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);
    const reports = makeReportHandlers(core, {
      pickMarkdownFile: async () => null,
      pickFolder: async () => null,
      saveFile: async () => null,
      revealInFolder: async () => {},
    } as Dialogs);
    const report = await reports.build('small-roadmap', TODAY);
    expect(report.ok).toBe(true);
  });

  it('settings.patch returns settings', async () => {
    const settings = makeSettingsHandlers(
      core,
      {
        available: () => true,
        get: async () => null,
        set: async () => {},
        delete: async () => {},
      } as SecretStore,
      {
        status: async () => ({}),
        get: () => ({ listModels: async () => [] }),
      } as unknown as ProviderRegistry,
    );
    const patched = await settings.patch({ theme: 'dark' });
    expect(patched.ok).toBe(true);
    if (patched.ok) expect(patched.data.theme).toBe('dark');
  });

  it('mentor preview/run return results', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);
    const mentor = makeMentorHandlers(core, {
      preview: async () => ({
        ok: true,
        data: { promptText: 'p', approxTokens: 1, sources: [], providerId: 'ollama' },
      }),
      run: async () => ({
        ok: true,
        data: {
          v: 1,
          roadmapId: 'small-roadmap',
          date: '2026-11-09',
          summary: 's',
          wins: [],
          gaps: [],
          advice: [],
          tomorrow: { focus: 'f', adjustments: [] },
          memoryUpdate: 'm',
          sources: [],
          provider: 'ollama',
          model: 'm',
          promptVersion: '1',
          createdAt: '2026-11-09T00:00:00.000Z',
        },
      }),
    } as MentorService);
    const prev = await mentor.preview({ roadmapId: 'small-roadmap', date: '2026-11-09' });
    expect(prev.ok).toBe(true);
    const run = await mentor.run({ roadmapId: 'small-roadmap', date: '2026-11-09' });
    expect(run.ok).toBe(true);
  });

  it('report dialog handlers use fake dialogs', async () => {
    const roadmap = makeRoadmapHandlers(core);
    await roadmap.import(FIXTURE);

    const dialogs = {
      pickMarkdownFile: async () => null,
      pickFolder: async () => ({ path: '/tmp/export' }),
      saveFile: async () => ({ path: '/tmp/backup.db' }),
      revealInFolder: async () => {},
    } as Dialogs;
    const reports = makeReportHandlers(core, dialogs);

    const exported = await reports.exportToFolder('small-roadmap', TODAY, 'markdown');
    expect(exported.ok).toBe(true);

    const exportedAll = await reports.exportAll('small-roadmap');
    expect(exportedAll.ok).toBe(true);

    const backed = await reports.backup();
    expect(backed.ok).toBe(true);
  });

  it('cancelled dialogs return null data', async () => {
    const dialogs = {
      pickMarkdownFile: async () => null,
      pickFolder: async () => null,
      saveFile: async () => null,
      revealInFolder: async () => {},
    } as Dialogs;
    const reports = makeReportHandlers(core, dialogs);

    const exported = await reports.exportToFolder('small-roadmap', TODAY, 'markdown');
    expect(exported.ok).toBe(true);
    if (exported.ok) expect(exported.data).toBeNull();

    const backed = await reports.backup();
    expect(backed.ok).toBe(true);
    if (backed.ok) expect(backed.data).toBeNull();
  });
});
