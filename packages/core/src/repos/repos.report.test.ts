import type { Clock, DailyReport } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { CoreError } from './error';
import { createReportRepo } from './reportRepo';

function report(date: string, doneTitle?: string): DailyReport {
  return {
    v: 1,
    roadmapId: 'sample',
    date,
    day: 1,
    pctToday: doneTitle === undefined ? 0 : 100,
    pctTotal: 0,
    streak: 0,
    done: doneTitle === undefined ? [] : [{ key: 'D01-T01', title: doneTitle }],
    missed: [],
    skipped: [],
    minutes: { estimated: 0 },
  };
}

function setup() {
  const state = { today: '2026-11-09' };
  const clock: Clock = {
    now: () => new Date(`${state.today}T08:00:00.000Z`),
    today: () => state.today,
  };
  const db = openDatabase(':memory:', { now: () => new Date(`${state.today}T08:00:00.000Z`) });
  return { db, state, repo: createReportRepo(db, clock) };
}

describe('ReportRepo', () => {
  it('round-trips a report and returns null when missing', () => {
    const { repo } = setup();
    expect(repo.get('sample', '2026-11-09')).toBeNull();

    const value = report('2026-11-09', 'Task');
    repo.save(value);
    expect(repo.get('sample', '2026-11-09')).toEqual(value);
  });

  it('overwrites the same date', () => {
    const { repo } = setup();
    repo.save(report('2026-11-09'));
    repo.save(report('2026-11-09', 'Now done'));

    expect(repo.get('sample', '2026-11-09')?.done).toHaveLength(1);
  });

  it('rejects past dates with IMMUTABLE', () => {
    const { state, repo } = setup();
    state.today = '2026-11-10';
    expect(() => repo.save(report('2026-11-09'))).toThrow(CoreError);

    try {
      repo.save(report('2026-11-09'));
    } catch (error) {
      expect((error as CoreError).code).toBe('IMMUTABLE');
    }
  });

  it('lists newest reports with limit and before filter', () => {
    const { state, repo } = setup();
    repo.save(report('2026-11-09'));
    state.today = '2026-11-10';
    repo.save(report('2026-11-10'));
    state.today = '2026-11-11';
    repo.save(report('2026-11-11'));

    expect(repo.recent('sample', 2).map((item) => item.date)).toEqual(['2026-11-11', '2026-11-10']);
    expect(repo.recent('sample', 5, '2026-11-11').map((item) => item.date)).toEqual([
      '2026-11-10',
      '2026-11-09',
    ]);
    expect(repo.recent('other', 5)).toEqual([]);
  });
});
