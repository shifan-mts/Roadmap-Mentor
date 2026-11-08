import type { Clock, Source } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { createSettingsRepo } from './settingsRepo';
import { createSourceCacheRepo } from './sourceCacheRepo';

const SOURCES: Source[] = [
  {
    id: 'S1',
    url: 'https://example.com',
    title: 'Example',
    site: 'other',
    excerpt: 'excerpt',
  },
];

function db() {
  return openDatabase(':memory:', { now: () => new Date('2026-11-09T08:00:00.000Z') });
}

describe('SettingsRepo', () => {
  it('returns the defaults', () => {
    const repo = createSettingsRepo(db());
    expect(repo.get()).toEqual({
      provider: 'ollama',
      models: {},
      ollamaUrl: 'http://127.0.0.1:11434',
      reminder: { enabled: true, time: '09:00', eveningCheck: true, eveningTime: '20:00' },
      research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
      theme: 'system',
      autostart: false,
      hideToTrayOnClose: false,
      confirmBeforeCloudSend: true,
    });
  });

  it('deep-merges patches and persists them', () => {
    const database = db();
    const repo = createSettingsRepo(database);
    const next = repo.patch({
      provider: 'gemini',
      reminder: { enabled: true, time: '07:30', eveningCheck: true, eveningTime: '21:00' },
      models: { gemini: 'gemini-2.0' },
    });

    expect(next.provider).toBe('gemini');
    expect(next.reminder.time).toBe('07:30');

    const fresh = createSettingsRepo(database).get();
    expect(fresh).toMatchObject({
      provider: 'gemini',
      models: { gemini: 'gemini-2.0' },
      reminder: { enabled: true, time: '07:30', eveningCheck: true, eveningTime: '21:00' },
      research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
    });
  });

  it('supports a partial nested patch and active roadmap', () => {
    const repo = createSettingsRepo(db());
    repo.patch({
      reminder: { enabled: true, time: '06:00', eveningCheck: false, eveningTime: '22:00' },
    });
    const next = repo.patch({
      activeRoadmapId: 'sample',
      research: { enabled: false, stackexchange: true, hackernews: true, reddit: true },
    });

    expect(next.activeRoadmapId).toBe('sample');
    expect(next.reminder.time).toBe('06:00');
    expect(next.research.reddit).toBe(true);
  });
});

describe('SourceCacheRepo', () => {
  function setup() {
    const state = { now: new Date('2026-11-09T08:00:00.000Z') };
    const clock: Clock = { now: () => state.now, today: () => '2026-11-09' };
    return { state, repo: createSourceCacheRepo(db(), clock) };
  }

  it('round-trips entries within the TTL', () => {
    const { repo } = setup();
    expect(repo.get('key', 60_000)).toBeNull();

    repo.put('key', SOURCES);
    expect(repo.get('key', 60_000)).toEqual(SOURCES);
  });

  it('expires entries and overwrites them', () => {
    const { state, repo } = setup();
    repo.put('key', SOURCES);

    state.now = new Date('2026-11-09T08:02:00.000Z');
    expect(repo.get('key', 60_000)).toBeNull();

    repo.put('key', []);
    expect(repo.get('key', 60_000)).toEqual([]);
  });
});
