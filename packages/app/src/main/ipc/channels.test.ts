import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCore } from '@rm/core';
import type { Clock, MentorService, ProviderRegistry, SecretStore } from '@rm/contracts';
import { CHANNELS } from '../../shared/channels';
import type { Dialogs } from '../dialogs';
import { makeRoadmapHandlers } from './roadmap';
import { makeTaskHandlers } from './tasks';
import { makeJournalHandlers } from './journal';
import { makeProgressHandlers } from './progress';
import { makeReportHandlers } from './reports';
import { makeMentorHandlers } from './mentor';
import { makeSettingsHandlers } from './settings';
import { makeSystemHandlers } from './system';

const FIXTURE = readFileSync(
  join(process.cwd(), '..', '..', 'fixtures', 'roadmaps', 'valid-small.md'),
  'utf8',
);

const clock: Clock = {
  now: () => new Date('2026-11-09T08:00:00.000Z'),
  today: () => '2026-11-09',
};

const dialogs: Dialogs = {
  pickMarkdownFile: async () => null,
  pickFolder: async () => null,
  saveFile: async () => null,
  revealInFolder: async () => {},
};

const secretStore = {
  available: () => true,
  get: async () => null,
  set: async () => {},
  delete: async () => {},
} as SecretStore;

const registry = {
  status: async () => ({}),
  get: () => ({ listModels: async () => [] }),
} as unknown as ProviderRegistry;

const mentor = {
  preview: async () => ({ ok: true, data: {} }),
  run: async () => ({ ok: true, data: {} }),
} as unknown as MentorService;

function expectedChannels(): Set<string> {
  const channels = new Set<string>();
  for (const [group, methods] of Object.entries(CHANNELS)) {
    for (const method of methods) channels.add(`${group}:${method}`);
  }
  return channels;
}

describe('ipc channel coverage', () => {
  let dir: string;
  let core: ReturnType<typeof createCore>;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'channels-'));
    core = createCore({ dbPath: join(dir, 'app.db'), clock });
  });

  afterEach(() => {
    core.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('registers one handler for every channel in the shared list', () => {
    const { memory, ...mentorFlat } = makeMentorHandlers(core, mentor, clock.today);
    const groups = {
      roadmap: makeRoadmapHandlers(core),
      tasks: makeTaskHandlers(core),
      journal: makeJournalHandlers(core),
      progress: makeProgressHandlers(core),
      reports: makeReportHandlers(core, dialogs),
      mentor: mentorFlat,
      settings: makeSettingsHandlers(core, secretStore, registry),
      system: makeSystemHandlers(dialogs, () => true),
    };

    const registered = new Set<string>();
    for (const [group, handlers] of Object.entries(groups)) {
      for (const method of Object.keys(handlers)) registered.add(`${group}:${method}`);
    }
    for (const method of Object.keys(memory)) registered.add(`mentor:memory:${method}`);

    expect(registered).toEqual(expectedChannels());
  });

  it('saves mentor memory with the contract signature', async () => {
    await makeRoadmapHandlers(core).import(FIXTURE);
    const { memory } = makeMentorHandlers(core, mentor, clock.today);

    const saved = await memory.save('small-roadmap', 'Keep the scope small.');
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.data.roadmapId).toBe('small-roadmap');
      expect(saved.data.summaryMd).toBe('Keep the scope small.');
      expect(saved.data.asOfDate).toBe('2026-11-09');
    }

    const invalid = await memory.save('small-roadmap', '');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error.code).toBe('VALIDATION');
  });
});
