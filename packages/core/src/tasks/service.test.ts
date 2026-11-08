import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Clock, ErrorCode, Result, TaskStatus } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { createJournalService } from '../journal/service';
import { createRoadmapService } from '../roadmap/service';
import { createTaskService, type TaskService } from './service';

const FIXED_ISO = '2026-11-09T08:00:00.000Z';

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), '../../fixtures/roadmaps', name), 'utf8');
}

function setup() {
  const state = { today: '2026-11-09' };
  const clock: Clock = {
    now: () => new Date(`${state.today}T08:00:00.000Z`),
    today: () => state.today,
  };
  const db = openDatabase(':memory:', { now: () => new Date(FIXED_ISO) });
  const roadmap = createRoadmapService(db, clock);
  roadmap.import(fixture('valid-small.md'));
  const tasks: TaskService = createTaskService(db, clock);
  return { db, state, clock, roadmap, tasks };
}

function expectOk<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

function expectErr<T>(result: Result<T>, code: ErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

describe('today', () => {
  it('returns the current day with tasks, resources and next day', () => {
    const { tasks } = setup();
    const view = expectOk(tasks.today('small-roadmap'));

    expect(view).toMatchObject({
      date: '2026-11-09',
      roadmapId: 'small-roadmap',
      dayNumber: 1,
      dayTitle: 'Getting Started',
      objectives: 'Set up the environment and learn the basics.',
      resources: ['https://developer.mozilla.org/'],
      completionCriteria: 'A script runs locally without errors.',
    });
    expect(view.tasks.map((task) => task.key)).toEqual(['D01-T01', 'D01-T02', 'D01-T03']);
    expect(view.tasks.every((task) => task.status === 'pending')).toBe(true);
    expect(view.tasks.every((task) => task.scheduledDate === '2026-11-09')).toBe(true);
    expect(view.overdue).toEqual([]);
    expect(view.nextDay).toEqual({
      number: 2,
      date: '2026-11-10',
      title: 'Build Something',
      taskCount: 3,
    });
    expect(view.milestone).toBeUndefined();
  });

  it('exposes the milestone on its day', () => {
    const { state, tasks } = setup();
    state.today = '2026-11-10';
    expect(expectOk(tasks.today('small-roadmap')).milestone).toBe('First working page');
  });

  it('moves pending tasks from earlier days into overdue', () => {
    const { state, tasks } = setup();
    expectOk(tasks.setStatus('small-roadmap', 'D01-T01', 'done'));
    state.today = '2026-11-10';

    const view = expectOk(tasks.today('small-roadmap'));
    expect(view.dayNumber).toBe(2);
    expect(view.overdue.map((task) => task.key)).toEqual(['D01-T02', 'D01-T03']);
    expect(view.tasks.map((task) => task.key)).toEqual(['D02-T01', 'D02-T02', 'D02-T03']);
  });

  it('handles days before the start and after the end', () => {
    const { state, tasks } = setup();

    state.today = '2026-11-08';
    const before = expectOk(tasks.today('small-roadmap'));
    expect(before.dayNumber).toBeNull();
    expect(before.tasks).toEqual([]);
    expect(before.resources).toEqual([]);
    expect(before.nextDay).toMatchObject({ number: 1, date: '2026-11-09', taskCount: 3 });

    state.today = '2026-11-12';
    const after = expectOk(tasks.today('small-roadmap'));
    expect(after.dayNumber).toBeNull();
    expect(after.tasks).toEqual([]);
    expect(after.overdue).toHaveLength(8);
    expect(after.nextDay).toBeUndefined();
  });

  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { tasks } = setup();
    expectErr(tasks.today('missing'), 'NOT_FOUND');
  });
});

describe('forDay', () => {
  it('lists the tasks of a day', () => {
    const { tasks } = setup();
    const list = expectOk(tasks.forDay('small-roadmap', 2));

    expect(list.map((task) => task.key)).toEqual(['D02-T01', 'D02-T02', 'D02-T03']);
    expect(list.every((task) => task.scheduledDate === '2026-11-10')).toBe(true);
    expect(list[0]).toMatchObject({
      key: 'D02-T01',
      origin: 'roadmap',
      dayNumber: 2,
      title: 'Build the page structure',
      estimateMin: 90,
      type: 'project',
      status: 'pending',
      overdue: false,
    });
  });

  it('applies schedule shifts', () => {
    const { roadmap, tasks } = setup();
    expectOk(roadmap.shiftSchedule('small-roadmap', 2, 2));
    expect(expectOk(tasks.forDay('small-roadmap', 2))[0]?.scheduledDate).toBe('2026-11-12');
  });

  it('validates the day number', () => {
    const { tasks } = setup();
    expectErr(tasks.forDay('small-roadmap', 0), 'VALIDATION');
    expectErr(tasks.forDay('small-roadmap', 4), 'VALIDATION');
    expectErr(tasks.forDay('small-roadmap', 1.5), 'VALIDATION');
    expectErr(tasks.forDay('missing', 1), 'NOT_FOUND');
  });

  it('attaches the journal entry', () => {
    const { db, tasks } = setup();
    db.prepare(
      `INSERT INTO journal (roadmap_id, task_key, how_done, blockers, difficulty, actual_min, updated_at)
       VALUES ('small-roadmap', 'D01-T02', 'read twice', 'none', 3, 65, ?)`,
    ).run(FIXED_ISO);

    const task = expectOk(tasks.forDay('small-roadmap', 1)).find((item) => item.key === 'D01-T02');
    expect(task?.journal).toEqual({
      taskKey: 'D01-T02',
      howDone: 'read twice',
      blockers: 'none',
      difficulty: 3,
      actualMin: 65,
      updatedAt: FIXED_ISO,
    });
  });
});

describe('setStatus', () => {
  it('marks a task done and returns the updated view', () => {
    const { tasks } = setup();
    const view = expectOk(tasks.setStatus('small-roadmap', 'D01-T01', 'done'));

    expect(view.status).toBe('done');
    expect(view.completedAt).toBe(FIXED_ISO);
    expect(view.overdue).toBe(false);
  });

  it('keeps the latest status', () => {
    const { tasks } = setup();
    tasks.setStatus('small-roadmap', 'D01-T01', 'done');
    const view = expectOk(tasks.setStatus('small-roadmap', 'D01-T01', 'skipped'));

    expect(view.status).toBe('skipped');
    expect(view.completedAt).toBeUndefined();
  });

  it('rejects unknown statuses, tasks and roadmaps', () => {
    const { tasks } = setup();
    expectErr(tasks.setStatus('small-roadmap', 'D01-T01', 'bogus' as TaskStatus), 'VALIDATION');
    expectErr(tasks.setStatus('small-roadmap', 'D99-T99', 'done'), 'NOT_FOUND');
    expectErr(tasks.setStatus('missing', 'D01-T01', 'done'), 'NOT_FOUND');
  });
});

describe('override', () => {
  it('applies title and estimate overrides', () => {
    const { tasks } = setup();
    expectOk(tasks.override('small-roadmap', 'D01-T01', { title: 'Renamed', estimateMin: 5 }));

    const task = expectOk(tasks.forDay('small-roadmap', 1)).find((item) => item.key === 'D01-T01');
    expect(task).toMatchObject({ title: 'Renamed', estimateMin: 5 });
  });

  it('hides overridden tasks from day and today views', () => {
    const { tasks } = setup();
    expectOk(tasks.override('small-roadmap', 'D01-T01', { hidden: true }));

    expect(expectOk(tasks.forDay('small-roadmap', 1)).map((item) => item.key)).toEqual([
      'D01-T02',
      'D01-T03',
    ]);
    expect(expectOk(tasks.today('small-roadmap')).tasks.map((item) => item.key)).toEqual([
      'D01-T02',
      'D01-T03',
    ]);
  });

  it('validates patches and targets', () => {
    const { tasks } = setup();
    expectErr(tasks.override('small-roadmap', 'D01-T01', { title: '  ' }), 'VALIDATION');
    expectErr(tasks.override('small-roadmap', 'D01-T01', { estimateMin: -1 }), 'VALIDATION');
    expectErr(tasks.override('small-roadmap', 'D01-T01', { estimateMin: 1.5 }), 'VALIDATION');
    expectErr(tasks.override('small-roadmap', 'D99-T99', { title: 'x' }), 'NOT_FOUND');
    expectErr(tasks.override('missing', 'D01-T01', { title: 'x' }), 'NOT_FOUND');
  });
});

describe('custom task status', () => {
  it('marks a custom task done', () => {
    const { tasks } = setup();
    const added = expectOk(
      tasks.addCustom({
        roadmapId: 'small-roadmap',
        date: '2026-11-09',
        title: 'Call the mentor',
        estimateMin: 20,
      }),
    );

    const view = expectOk(tasks.setStatus('small-roadmap', added.key, 'done'));
    expect(view).toMatchObject({
      key: 'C-1',
      origin: 'custom',
      dayNumber: null,
      scheduledDate: '2026-11-09',
      title: 'Call the mentor',
      estimateMin: 20,
      status: 'done',
      completedAt: FIXED_ISO,
      overdue: false,
    });
  });

  it('clears completedAt when a custom task is skipped', () => {
    const { tasks } = setup();
    expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-09', title: 'Call the mentor' }),
    );
    expectOk(tasks.setStatus('small-roadmap', 'C-1', 'done'));

    const view = expectOk(tasks.setStatus('small-roadmap', 'C-1', 'skipped'));
    expect(view.status).toBe('skipped');
    expect(view.completedAt).toBeUndefined();
  });

  it('rejects unknown custom ids and the same id from another roadmap', () => {
    const { roadmap, tasks } = setup();
    expectErr(tasks.setStatus('small-roadmap', 'C-99', 'done'), 'NOT_FOUND');

    expectOk(roadmap.import(fixture('valid-30day.md')));
    const other = expectOk(
      tasks.addCustom({
        roadmapId: 'fullstack-roadmap',
        date: '2026-11-09',
        title: 'Other roadmap task',
      }),
    );
    expect(other.key).toBe('C-1');
    expectErr(tasks.setStatus('small-roadmap', other.key, 'done'), 'NOT_FOUND');
    expectOk(tasks.setStatus('fullstack-roadmap', other.key, 'done'));
  });

  it('includes the journal for today and overdue custom tasks', () => {
    const { db, clock, tasks } = setup();
    const journal = createJournalService(db, clock);
    expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-09', title: 'Today chore' }),
    );
    expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-07', title: 'Old chore' }),
    );
    expectOk(journal.save('small-roadmap', { taskKey: 'C-1', howDone: 'today done' }));
    expectOk(journal.save('small-roadmap', { taskKey: 'C-2', howDone: 'old done' }));

    const view = expectOk(tasks.today('small-roadmap'));
    expect(view.tasks.find((item) => item.key === 'C-1')?.journal?.howDone).toBe('today done');
    expect(view.overdue.find((item) => item.key === 'C-2')?.journal?.howDone).toBe('old done');
  });
});

describe('addCustom', () => {
  it('adds a custom task for today', () => {
    const { tasks } = setup();
    const view = expectOk(
      tasks.addCustom({
        roadmapId: 'small-roadmap',
        date: '2026-11-09',
        title: 'Call the mentor',
        estimateMin: 20,
      }),
    );

    expect(view).toMatchObject({
      key: 'C-1',
      origin: 'custom',
      dayNumber: null,
      scheduledDate: '2026-11-09',
      title: 'Call the mentor',
      estimateMin: 20,
      type: 'other',
      status: 'pending',
      overdue: false,
    });

    const today = expectOk(tasks.today('small-roadmap'));
    expect(today.tasks.at(-1)?.key).toBe('C-1');
  });

  it('shows past custom tasks as overdue', () => {
    const { tasks } = setup();
    const view = expectOk(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-07', title: 'Old chore' }),
    );
    expect(view.overdue).toBe(true);

    const today = expectOk(tasks.today('small-roadmap'));
    expect(today.tasks.map((item) => item.key)).not.toContain('C-1');
    expect(today.overdue.map((item) => item.key)).toContain('C-1');
  });

  it('validates the input', () => {
    const { tasks } = setup();
    expectErr(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-11-09', title: '  ' }),
      'VALIDATION',
    );
    expectErr(
      tasks.addCustom({ roadmapId: 'small-roadmap', date: '2026-13-40', title: 'x' }),
      'VALIDATION',
    );
    expectErr(
      tasks.addCustom({
        roadmapId: 'small-roadmap',
        date: '2026-11-09',
        title: 'x',
        estimateMin: -1,
      }),
      'VALIDATION',
    );
    expectErr(
      tasks.addCustom({ roadmapId: 'missing', date: '2026-11-09', title: 'x' }),
      'NOT_FOUND',
    );
  });
});
