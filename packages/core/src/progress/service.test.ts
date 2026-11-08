import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Clock, ErrorCode, Result, TaskStatus } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { createRoadmapService } from '../roadmap/service';
import { createProgressService, type ProgressService } from './service';

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), '../../fixtures/roadmaps', name), 'utf8');
}

function setup() {
  const state = { today: '2026-11-09' };
  const clock: Clock = {
    now: () => new Date(`${state.today}T08:00:00.000Z`),
    today: () => state.today,
  };
  const db = openDatabase(':memory:', { now: () => new Date(`${state.today}T08:00:00.000Z`) });
  const roadmap = createRoadmapService(db, clock);
  roadmap.import(fixture('valid-small.md'));
  const progress: ProgressService = createProgressService(db, clock);
  return { db, state, clock, roadmap, progress };
}

function expectOk<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

function expectErr<T>(result: Result<T>, code: ErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

function mark(
  db: ReturnType<typeof setup>['db'],
  key: string,
  status: TaskStatus,
  at: string,
): void {
  db.prepare(
    `INSERT INTO task_state (roadmap_id, task_key, status, updated_at, completed_at)
     VALUES ('small-roadmap', ?, ?, ?, ?)
     ON CONFLICT(roadmap_id, task_key) DO UPDATE SET
       status = excluded.status, updated_at = excluded.updated_at,
       completed_at = excluded.completed_at`,
  ).run(key, status, `${at}T08:00:00.000Z`, status === 'done' ? `${at}T08:00:00.000Z` : null);
}

describe('overview', () => {
  it('starts with everything pending', () => {
    const { progress } = setup();
    expect(expectOk(progress.overview('small-roadmap'))).toEqual({
      roadmapId: 'small-roadmap',
      totalTasks: 8,
      done: 0,
      skipped: 0,
      pending: 8,
      pctDone: 0,
      streakDays: 0,
      currentDay: 1,
      behindByDays: 0,
      overdueCount: 0,
      nextMilestone: { day: 2, title: 'First working page', date: '2026-11-10' },
    });
  });

  it('counts done, skipped, overdue and days behind', () => {
    const { db, state, progress } = setup();
    mark(db, 'D01-T01', 'done', '2026-11-10');
    mark(db, 'D01-T02', 'skipped', '2026-11-10');
    state.today = '2026-11-10';

    expect(expectOk(progress.overview('small-roadmap'))).toMatchObject({
      totalTasks: 8,
      done: 1,
      skipped: 1,
      pending: 6,
      pctDone: 14,
      streakDays: 1,
      currentDay: 2,
      behindByDays: 1,
      overdueCount: 1,
      nextMilestone: { day: 2, title: 'First working page', date: '2026-11-10' },
    });
  });

  it('excludes skipped tasks from the percentage', () => {
    const { db, progress } = setup();
    const keys = [
      'D01-T01',
      'D01-T02',
      'D01-T03',
      'D02-T01',
      'D02-T02',
      'D02-T03',
      'D03-T01',
      'D03-T02',
    ];
    mark(db, 'D01-T01', 'done', '2026-11-09');
    for (const key of keys.slice(1)) mark(db, key, 'skipped', '2026-11-09');

    expect(expectOk(progress.overview('small-roadmap'))).toMatchObject({
      done: 1,
      skipped: 7,
      pending: 0,
      pctDone: 100,
    });
  });

  it('handles the schedule around milestones', () => {
    const { state, progress } = setup();

    state.today = '2026-11-08';
    expect(expectOk(progress.overview('small-roadmap'))).toMatchObject({
      currentDay: null,
      nextMilestone: { day: 2, title: 'First working page', date: '2026-11-10' },
    });

    state.today = '2026-11-12';
    const afterEnd = expectOk(progress.overview('small-roadmap'));
    expect(afterEnd).toMatchObject({
      currentDay: null,
      overdueCount: 8,
      behindByDays: 3,
    });
    expect(afterEnd).not.toHaveProperty('nextMilestone');
  });

  it('counts a streak ending today or yesterday', () => {
    const { db, state, progress } = setup();
    mark(db, 'D01-T01', 'done', '2026-11-08');
    mark(db, 'D01-T02', 'done', '2026-11-09');
    mark(db, 'D01-T03', 'done', '2026-11-10');

    state.today = '2026-11-10';
    expect(expectOk(progress.overview('small-roadmap')).streakDays).toBe(3);
    state.today = '2026-11-11';
    expect(expectOk(progress.overview('small-roadmap')).streakDays).toBe(3);
    state.today = '2026-11-12';
    expect(expectOk(progress.overview('small-roadmap')).streakDays).toBe(0);
  });

  it('measures days behind from the earliest overdue task', () => {
    const { db, state, roadmap, progress } = setup();
    for (const key of ['D01-T01', 'D01-T02', 'D01-T03']) mark(db, key, 'done', '2026-11-09');
    expectOk(roadmap.shiftSchedule('small-roadmap', 2, 2));

    state.today = '2026-11-10';
    expect(expectOk(progress.overview('small-roadmap'))).toMatchObject({
      currentDay: null,
      overdueCount: 0,
      behindByDays: 0,
    });

    state.today = '2026-11-13';
    expect(expectOk(progress.overview('small-roadmap'))).toMatchObject({
      currentDay: 3,
      overdueCount: 3,
      behindByDays: 1,
    });
  });

  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { progress } = setup();
    expectErr(progress.overview('missing'), 'NOT_FOUND');
  });
});

describe('series', () => {
  it('builds daily and weekly points', () => {
    const { db, progress } = setup();
    mark(db, 'D01-T01', 'done', '2026-11-09');
    mark(db, 'D01-T02', 'skipped', '2026-11-09');
    mark(db, 'D02-T01', 'done', '2026-11-10');

    expect(expectOk(progress.series('small-roadmap'))).toEqual({
      daily: [
        { date: '2026-11-09', planned: 3, done: 1 },
        { date: '2026-11-10', planned: 3, done: 1 },
        { date: '2026-11-11', planned: 2, done: 0 },
      ],
      weekly: [{ week: 1, planned: 8, done: 2, pct: 25 }],
    });
  });

  it('filters by range', () => {
    const { db, progress } = setup();
    mark(db, 'D02-T01', 'done', '2026-11-10');

    expect(
      expectOk(progress.series('small-roadmap', { from: '2026-11-10', to: '2026-11-10' })),
    ).toEqual({
      daily: [{ date: '2026-11-10', planned: 3, done: 1 }],
      weekly: [{ week: 1, planned: 3, done: 1, pct: 33 }],
    });
  });

  it('fills gaps and aggregates weeks', () => {
    const { roadmap, progress } = setup();
    expectOk(roadmap.shiftSchedule('small-roadmap', 2, 5));

    const series = expectOk(progress.series('small-roadmap'));
    expect(series.daily).toHaveLength(8);
    expect(series.daily[0]).toEqual({ date: '2026-11-09', planned: 3, done: 0 });
    expect(series.daily[1]).toEqual({ date: '2026-11-10', planned: 0, done: 0 });
    expect(series.daily[6]).toEqual({ date: '2026-11-15', planned: 3, done: 0 });
    expect(series.weekly).toEqual([
      { week: 1, planned: 6, done: 0, pct: 0 },
      { week: 2, planned: 2, done: 0, pct: 0 },
    ]);
  });

  it('aggregates tasks that share a date', () => {
    const { roadmap, progress } = setup();
    expectOk(roadmap.shiftSchedule('small-roadmap', 2, -1));

    const series = expectOk(progress.series('small-roadmap'));
    expect(series.daily).toEqual([
      { date: '2026-11-09', planned: 6, done: 0 },
      { date: '2026-11-10', planned: 2, done: 0 },
    ]);
  });

  it('validates ranges and the roadmap', () => {
    const { progress } = setup();
    expectErr(progress.series('missing'), 'NOT_FOUND');
    expectErr(progress.series('small-roadmap', { from: '2026-13-01' }), 'VALIDATION');
    expectErr(progress.series('small-roadmap', { to: 'soon' }), 'VALIDATION');
    expectErr(
      progress.series('small-roadmap', { from: '2026-11-11', to: '2026-11-09' }),
      'VALIDATION',
    );
  });
});
