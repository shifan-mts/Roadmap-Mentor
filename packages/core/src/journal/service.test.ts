import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Clock, ErrorCode, Result } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { createRoadmapService } from '../roadmap/service';
import { createTaskService, type TaskService } from '../tasks/service';
import { createJournalService, type JournalService } from './service';

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), '../../fixtures/roadmaps', name), 'utf8');
}

function setup(): { state: { today: string }; journal: JournalService; tasks: TaskService } {
  const state = { today: '2026-11-09' };
  const clock: Clock = {
    now: () => new Date(`${state.today}T08:00:00.000Z`),
    today: () => state.today,
  };
  const db = openDatabase(':memory:', { now: () => new Date(`${state.today}T08:00:00.000Z`) });
  createRoadmapService(db, clock).import(fixture('valid-small.md'));
  return {
    state,
    journal: createJournalService(db, clock),
    tasks: createTaskService(db, clock),
  };
}

function expectOk<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

function expectErr<T>(result: Result<T>, code: ErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

describe('save', () => {
  it('stores a complete entry', () => {
    const { journal } = setup();
    const saved = expectOk(
      journal.save('small-roadmap', {
        taskKey: 'D01-T01',
        howDone: 'installed with pnpm',
        blockers: 'none',
        difficulty: 2,
        actualMin: 35,
      }),
    );

    expect(saved).toEqual({
      taskKey: 'D01-T01',
      howDone: 'installed with pnpm',
      blockers: 'none',
      difficulty: 2,
      actualMin: 35,
      updatedAt: '2026-11-09T08:00:00.000Z',
    });
  });

  it('stores a partial entry and updates it', () => {
    const { state, journal } = setup();
    const first = expectOk(journal.save('small-roadmap', { taskKey: 'D01-T01', howDone: 'x' }));
    expect(first.blockers).toBeUndefined();

    state.today = '2026-11-10';
    const second = expectOk(journal.save('small-roadmap', { taskKey: 'D01-T01', difficulty: 4 }));
    expect(second).toEqual({
      taskKey: 'D01-T01',
      difficulty: 4,
      updatedAt: '2026-11-10T08:00:00.000Z',
    });
  });

  it('validates difficulty and actual minutes', () => {
    const { journal } = setup();
    expectErr(
      journal.save('small-roadmap', { taskKey: 'D01-T01', difficulty: 0 as 1 }),
      'VALIDATION',
    );
    expectErr(
      journal.save('small-roadmap', { taskKey: 'D01-T01', difficulty: 6 as 1 }),
      'VALIDATION',
    );
    expectErr(
      journal.save('small-roadmap', { taskKey: 'D01-T01', difficulty: 2.5 as 1 }),
      'VALIDATION',
    );
    expectErr(journal.save('small-roadmap', { taskKey: 'D01-T01', actualMin: -1 }), 'VALIDATION');
    expectErr(journal.save('small-roadmap', { taskKey: 'D01-T01', actualMin: 1.5 }), 'VALIDATION');
  });

  it('rejects unknown roadmaps and tasks', () => {
    const { journal } = setup();
    expectErr(journal.save('missing', { taskKey: 'D01-T01' }), 'NOT_FOUND');
    expectErr(journal.save('small-roadmap', { taskKey: 'D99-T99' }), 'NOT_FOUND');
  });

  it('saves a custom task journal', () => {
    const { tasks, journal } = setup();
    expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-09', title: 'Call the mentor' }),
    );

    const saved = expectOk(
      journal.save('small-roadmap', { taskKey: 'C-1', howDone: 'called', actualMin: 10 }),
    );
    expect(saved).toMatchObject({ taskKey: 'C-1', howDone: 'called', actualMin: 10 });
  });

  it('rejects unknown custom task ids', () => {
    const { journal } = setup();
    expectErr(journal.save('small-roadmap', { taskKey: 'C-99' }), 'NOT_FOUND');
  });
});

describe('get', () => {
  it('returns the entry or null', () => {
    const { journal } = setup();
    expect(expectOk(journal.get('small-roadmap', 'D01-T01'))).toBeNull();

    journal.save('small-roadmap', { taskKey: 'D01-T01', howDone: 'did it' });
    expect(expectOk(journal.get('small-roadmap', 'D01-T01'))).toMatchObject({
      taskKey: 'D01-T01',
      howDone: 'did it',
    });
  });

  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { journal } = setup();
    expectErr(journal.get('missing', 'D01-T01'), 'NOT_FOUND');
  });

  it('returns a saved custom task journal', () => {
    const { tasks, journal } = setup();
    expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-09', title: 'Call the mentor' }),
    );
    expect(expectOk(journal.get('small-roadmap', 'C-1'))).toBeNull();

    journal.save('small-roadmap', { taskKey: 'C-1', howDone: 'called' });
    expect(expectOk(journal.get('small-roadmap', 'C-1'))).toMatchObject({
      taskKey: 'C-1',
      howDone: 'called',
    });
  });

  it('returns NOT_FOUND for an unknown custom task id', () => {
    const { journal } = setup();
    expectErr(journal.get('small-roadmap', 'C-99'), 'NOT_FOUND');
  });
});

describe('list', () => {
  it('returns entries with title and date, newest first', () => {
    const { state, journal } = setup();
    journal.save('small-roadmap', { taskKey: 'D01-T01', howDone: 'first' });
    state.today = '2026-11-10';
    journal.save('small-roadmap', { taskKey: 'D02-T01', howDone: 'second' });

    const rows = expectOk(journal.list('small-roadmap'));
    expect(rows.map((row) => row.taskKey)).toEqual(['D02-T01', 'D01-T01']);
    expect(rows[0]).toMatchObject({
      title: 'Build the page structure',
      date: '2026-11-10',
      howDone: 'second',
    });
  });

  it('filters by date range', () => {
    const { state, journal } = setup();
    journal.save('small-roadmap', { taskKey: 'D01-T01' });
    state.today = '2026-11-10';
    journal.save('small-roadmap', { taskKey: 'D02-T01' });
    state.today = '2026-11-11';
    journal.save('small-roadmap', { taskKey: 'D03-T01' });

    expect(expectOk(journal.list('small-roadmap', { from: '2026-11-10' }))).toHaveLength(2);
    expect(expectOk(journal.list('small-roadmap', { to: '2026-11-10' }))).toHaveLength(2);
    expect(
      expectOk(journal.list('small-roadmap', { from: '2026-11-10', to: '2026-11-10' })),
    ).toHaveLength(1);
  });

  it('searches how-done, blockers and task titles literally', () => {
    const { state, journal } = setup();
    journal.save('small-roadmap', { taskKey: 'D01-T01', howDone: 'reached 100% coverage' });
    state.today = '2026-11-10';
    journal.save('small-roadmap', { taskKey: 'D02-T01', blockers: 'learned CSS' });
    state.today = '2026-11-11';
    journal.save('small-roadmap', { taskKey: 'D03-T02' });

    expect(
      expectOk(journal.list('small-roadmap', { query: '100%' })).map((row) => row.taskKey),
    ).toEqual(['D01-T01']);
    expect(
      expectOk(journal.list('small-roadmap', { query: 'css' })).map((row) => row.taskKey),
    ).toEqual(['D02-T01']);
    expect(
      expectOk(journal.list('small-roadmap', { query: 'deploy' })).map((row) => row.taskKey),
    ).toEqual(['D03-T02']);
  });

  it('uses the custom task title', () => {
    const { tasks, journal } = setup();
    expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-09', title: 'Call the mentor' }),
    );
    journal.save('small-roadmap', { taskKey: 'C-1', howDone: 'called' });

    const rows = expectOk(journal.list('small-roadmap'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ taskKey: 'C-1', title: 'Call the mentor' });
  });

  it('validates filters and the roadmap', () => {
    const { state, journal } = setup();
    state.today = '2026-11-09';
    journal.save('small-roadmap', { taskKey: 'D01-T01' });

    expectErr(journal.list('missing'), 'NOT_FOUND');
    expectErr(journal.list('small-roadmap', { from: '2026-13-01' }), 'VALIDATION');
    expectErr(journal.list('small-roadmap', { to: 'soon' }), 'VALIDATION');
  });
});
