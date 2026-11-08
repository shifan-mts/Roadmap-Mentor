import type { Clock } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { createCore } from './index';

const clock: Clock = {
  now: () => new Date('2026-11-09T08:00:00.000Z'),
  today: () => '2026-11-09',
};

describe('core package', () => {
  it('exposes the full public API', () => {
    const core = createCore({ dbPath: ':memory:', clock });

    expect(Object.keys(core).sort()).toEqual([
      'close',
      'journal',
      'parser',
      'progress',
      'reports',
      'repos',
      'roadmaps',
      'tasks',
    ]);
    expect(core.repos.settings.get().provider).toBe('ollama');

    core.close();
  });
});
