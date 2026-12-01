import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Clock, ErrorCode, Result } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase, type Db } from '../db';
import { createRoadmapService, type RoadmapService } from './service';

const FIXED = new Date('2026-11-09T08:00:00.000Z');
const clock: Clock = { now: () => FIXED, today: () => '2026-11-09' };

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), '../../fixtures/roadmaps', name), 'utf8');
}

function setup(): { db: Db; service: RoadmapService } {
  const db = openDatabase(':memory:', { now: () => FIXED });
  return { db, service: createRoadmapService(db, clock) };
}

function expectOk<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

function expectErr<T>(result: Result<T>, code: ErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

function roadmap(dayBody: string, duration = 1): string {
  return `---
id: sample
title: Sample Roadmap
start_date: 2026-11-09
duration: ${duration}
version: 1
---

${dayBody}`;
}

const DAY_ONE = `## Day 01 - One

### Tasks
- [ ] \`D01-T01\` First task
  - Estimate: 30m
  - Type: practical
- [ ] \`D01-T02\` Second task
  - Type: learning
`;

describe('validate', () => {
  it('returns a summary for a valid roadmap', () => {
    const { service } = setup();
    const result = service.validate(fixture('valid-small.md'));

    expect(result.issues).toEqual([]);
    expect(result.summary).toMatchObject({
      id: 'small-roadmap',
      title: 'Small Test Roadmap',
      startDate: '2026-11-09',
      durationDays: 3,
      totalTasks: 8,
      archived: false,
    });
  });

  it('returns issues and no summary for invalid input', () => {
    const { service } = setup();
    const result = service.validate('# not a roadmap');

    expect(result.summary).toBeUndefined();
    expect(result.issues[0]?.code).toBe('MISSING_FRONTMATTER');
  });
});

describe('import and list', () => {
  it('imports a roadmap and lists it', () => {
    const { service } = setup();
    const imported = expectOk(service.import(fixture('valid-small.md')));

    expect(imported).toMatchObject({
      id: 'small-roadmap',
      totalTasks: 8,
      archived: false,
      addedTasks: 8,
      archivedTasks: 0,
    });
    expect(service.list()).toEqual([
      {
        id: 'small-roadmap',
        title: 'Small Test Roadmap',
        startDate: '2026-11-09',
        durationDays: 3,
        totalTasks: 8,
        archived: false,
      },
    ]);
  });

  it('rejects an invalid roadmap', () => {
    const { service } = setup();
    const result = service.import('nope');
    expectErr(result, 'VALIDATION');
    expect(service.list()).toEqual([]);
  });

  it('is idempotent on a second import', () => {
    const { service } = setup();
    service.import(fixture('valid-small.md'));
    const second = expectOk(service.import(fixture('valid-small.md')));

    expect(second.addedTasks).toBe(0);
    expect(second.archivedTasks).toBe(0);
    expect(second.totalTasks).toBe(8);
    expect(service.list()).toHaveLength(1);
  });

  it('archives removed tasks and adds new ones without losing state', () => {
    const { db, service } = setup();
    service.import(roadmap(DAY_ONE));

    db.prepare(
      `INSERT INTO task_state (roadmap_id, task_key, status, updated_at, completed_at)
       VALUES ('sample', 'D01-T01', 'done', ?, ?)`,
    ).run(FIXED.toISOString(), FIXED.toISOString());
    db.prepare(
      `INSERT INTO journal (roadmap_id, task_key, how_done, updated_at)
       VALUES ('sample', 'D01-T01', 'quietly', ?)`,
    ).run(FIXED.toISOString());

    const changed = roadmap(`## Day 01 - One

### Tasks
- [ ] \`D01-T01\` First task
  - Type: practical
- [ ] \`D01-T03\` Third task
  - Type: project
`);
    const result = expectOk(service.import(changed));

    expect(result).toMatchObject({ addedTasks: 1, archivedTasks: 1, totalTasks: 2 });

    const detail = expectOk(service.get('sample'));
    expect(detail.days[0]?.tasks.map((task) => task.key)).toEqual(['D01-T01', 'D01-T03']);

    const state = db
      .prepare("SELECT status FROM task_state WHERE roadmap_id = 'sample' AND task_key = 'D01-T01'")
      .get() as { status: string };
    expect(state.status).toBe('done');

    const journal = db
      .prepare("SELECT how_done AS howDone FROM journal WHERE roadmap_id = 'sample'")
      .get() as { howDone: string };
    expect(journal.howDone).toBe('quietly');

    const archived = db
      .prepare("SELECT archived FROM tasks WHERE roadmap_id = 'sample' AND key = 'D01-T02'")
      .get() as { archived: number };
    expect(archived.archived).toBe(1);
  });

  it('restores an archived roadmap when imported again', () => {
    const { service } = setup();
    service.import(fixture('valid-small.md'));
    expectOk(service.archive('small-roadmap'));
    expect(service.list()[0]?.archived).toBe(true);

    service.import(fixture('valid-small.md'));
    expect(service.list()[0]?.archived).toBe(false);
  });
});

describe('get', () => {
  it('returns meta and ordered days with tasks', () => {
    const { service } = setup();
    service.import(fixture('valid-small.md'));
    const detail = expectOk(service.get('small-roadmap'));

    expect(detail.meta).toMatchObject({
      id: 'small-roadmap',
      durationDays: 3,
      milestones: [{ day: 2, title: 'First working page' }],
    });
    expect(detail.days.map((day) => day.number)).toEqual([1, 2, 3]);
    expect(detail.days[0]?.tasks[0]).toMatchObject({
      key: 'D01-T01',
      title: 'Install the toolchain',
      estimateMin: 30,
      type: 'practical',
      outcome: 'A working local setup',
    });
    expect(detail.days[0]?.resources).toEqual(['https://developer.mozilla.org/']);
  });

  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { service } = setup();
    expectErr(service.get('missing'), 'NOT_FOUND');
  });
});

describe('archive', () => {
  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { service } = setup();
    expectErr(service.archive('missing'), 'NOT_FOUND');
  });
});

describe('delete', () => {
  it('removes a roadmap and all of its related rows', () => {
    const { db, service } = setup();
    service.import(fixture('valid-small.md'));

    const cleared = service.delete('small-roadmap');
    expectOk(cleared);

    expect(service.list()).toEqual([]);
    for (const table of ['days', 'tasks', 'reports', 'mentor_feedback', 'journal']) {
      const row = db
        .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE roadmap_id = ?`)
        .get('small-roadmap') as { n: number };
      expect(row.n).toBe(0);
    }
  });

  it('clears the active roadmap setting when deleting the active one', () => {
    const { db, service } = setup();
    service.import(fixture('valid-small.md'));

    // Mark it active through the settings table the app uses.
    db.prepare(
      `INSERT INTO settings (key, value_json) VALUES ('app', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
    ).run(JSON.stringify({ activeRoadmapId: 'small-roadmap' }));

    expectOk(service.delete('small-roadmap'));

    const row = db.prepare("SELECT value_json FROM settings WHERE key = 'app'").get() as {
      value_json: string;
    };
    expect(JSON.parse(row.value_json).activeRoadmapId).toBeUndefined();
  });

  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { service } = setup();
    expectErr(service.delete('missing'), 'NOT_FOUND');
  });
});

describe('shiftSchedule', () => {
  it('stores a shift for a roadmap', () => {
    const { db, service } = setup();
    service.import(fixture('valid-small.md'));

    expectOk(service.shiftSchedule('small-roadmap', 2, 3));

    const rows = db.prepare('SELECT from_day AS fromDay, days FROM schedule_shifts').all() as {
      fromDay: number;
      days: number;
    }[];
    expect(rows).toEqual([{ fromDay: 2, days: 3 }]);
  });

  it('lists saved shifts with their amounts', () => {
    const { service } = setup();
    service.import(fixture('valid-small.md'));

    expectOk(service.shiftSchedule('small-roadmap', 2, 3));
    expectOk(service.shiftSchedule('small-roadmap', 2, -1));

    const listed = expectOk(service.shifts('small-roadmap'));
    expect(listed).toHaveLength(2);
    expect(listed.map((shift) => shift.days).sort((a, b) => a - b)).toEqual([-1, 3]);
    expect(
      listed.every((shift) => shift.fromDay === 2 && typeof shift.createdAt === 'string'),
    ).toBe(true);
    expectErr(service.shifts('missing'), 'NOT_FOUND');
  });

  it('clears all saved shifts', () => {
    const { service } = setup();
    service.import(fixture('valid-small.md'));

    expectOk(service.shiftSchedule('small-roadmap', 2, 3));
    expectOk(service.shiftSchedule('small-roadmap', 4, -1));
    expectOk(service.clearShifts('small-roadmap'));

    expect(expectOk(service.shifts('small-roadmap'))).toEqual([]);
    expectErr(service.clearShifts('missing'), 'NOT_FOUND');
  });

  it('accepts negative shifts and rejects invalid input', () => {
    const { service } = setup();
    service.import(fixture('valid-small.md'));

    expectOk(service.shiftSchedule('small-roadmap', 1, -2));
    expectErr(service.shiftSchedule('small-roadmap', 0, 2), 'VALIDATION');
    expectErr(service.shiftSchedule('small-roadmap', 1, 1.5), 'VALIDATION');
    expectErr(service.shiftSchedule('missing', 1, 2), 'NOT_FOUND');
  });
});
